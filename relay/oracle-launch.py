"""Create the Careerjet relay VM on Oracle Cloud Always Free (A1.Flex 1 OCPU / 6 GB, Ubuntu 24.04 ARM).

A1 capacity in me-riyadh-1 is often full, so this retries until Oracle has room.
Run with the OCI SDK venv:  E:/Tools/oci-venv/Scripts/python relay/oracle-launch.py
Config + keys live in credentials/ (gitignored).
Only Always Free resources are created (A1.Flex within 4 OCPU/24 GB, 50 GB boot, VCN), so nothing is billed.
"""
import base64, os, pathlib, sys, time
import oci

ROOT = pathlib.Path(__file__).resolve().parent.parent
CRED = ROOT / "credentials"
cfg = oci.config.from_file(os.environ.get("OCI_CONFIG", str(CRED / "oci_config")))
TEN = cfg["tenancy"]
NAME = "careerjet-relay"
WAIT = 90  # seconds between capacity retries
ONCE = os.environ.get("ONCE") == "1"  # GitHub Actions: one short burst per run, cron retries

net = oci.core.VirtualNetworkClient(cfg)
comp = oci.core.ComputeClient(cfg)
ident = oci.identity.IdentityClient(cfg)


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def ensure_network():
    vcns = [v for v in net.list_vcns(TEN).data if v.lifecycle_state == "AVAILABLE"]
    vcn = vcns[0] if vcns else net.create_vcn(oci.core.models.CreateVcnDetails(
        compartment_id=TEN, cidr_blocks=["10.0.0.0/16"], display_name="relay-vcn", dns_label="relayvcn")).data
    oci.wait_until(net, net.get_vcn(vcn.id), "lifecycle_state", "AVAILABLE")
    log("vcn", vcn.display_name)

    igws = net.list_internet_gateways(TEN, vcn_id=vcn.id).data
    igw = igws[0] if igws else net.create_internet_gateway(oci.core.models.CreateInternetGatewayDetails(
        compartment_id=TEN, vcn_id=vcn.id, is_enabled=True, display_name="relay-igw")).data
    oci.wait_until(net, net.get_internet_gateway(igw.id), "lifecycle_state", "AVAILABLE")

    rt = net.get_route_table(vcn.default_route_table_id).data
    if not any(r.destination == "0.0.0.0/0" for r in rt.route_rules):
        net.update_route_table(rt.id, oci.core.models.UpdateRouteTableDetails(route_rules=rt.route_rules + [
            oci.core.models.RouteRule(destination="0.0.0.0/0", destination_type="CIDR_BLOCK", network_entity_id=igw.id)]))

    sl = net.get_security_list(vcn.default_security_list_id).data
    have = {(r.tcp_options.destination_port_range.min if r.tcp_options and r.tcp_options.destination_port_range else None)
            for r in sl.ingress_security_rules}
    add = [oci.core.models.IngressSecurityRule(protocol="6", source="0.0.0.0/0",
           tcp_options=oci.core.models.TcpOptions(destination_port_range=oci.core.models.PortRange(min=p, max=p)))
           for p in (22, 80, 443) if p not in have]
    if add:
        net.update_security_list(sl.id, oci.core.models.UpdateSecurityListDetails(
            ingress_security_rules=sl.ingress_security_rules + add))

    subs = [s for s in net.list_subnets(TEN, vcn_id=vcn.id).data
            if s.lifecycle_state == "AVAILABLE" and not s.prohibit_public_ip_on_vnic]
    if subs:
        sub = subs[0]
    else:
        cidr = "10.0.0.0/24" if "10.0.0.0/16" in (vcn.cidr_blocks or []) else vcn.cidr_blocks[0]
        sub = net.create_subnet(oci.core.models.CreateSubnetDetails(
            compartment_id=TEN, vcn_id=vcn.id, cidr_block=cidr, display_name="relay-public",
            route_table_id=vcn.default_route_table_id, security_list_ids=[vcn.default_security_list_id],
            prohibit_public_ip_on_vnic=False)).data
        oci.wait_until(net, net.get_subnet(sub.id), "lifecycle_state", "AVAILABLE")
    log("subnet", sub.display_name, sub.cidr_block)
    return sub


def existing():
    for i in comp.list_instances(TEN).data:
        if i.display_name == NAME and i.lifecycle_state not in ("TERMINATED", "TERMINATING"):
            return i


def main():
    inst = existing()
    if not inst:
        sub = ensure_network()
        ad = ident.list_availability_domains(TEN).data[0].name
        def build(shape):
            imgs = comp.list_images(TEN, operating_system="Canonical Ubuntu", operating_system_version="24.04",
                                    shape=shape, sort_by="TIMECREATED", sort_order="DESC").data
            img = next(i for i in imgs if "Minimal" not in i.display_name)
            log(shape, "image", img.display_name)
            flex = shape.endswith(".Flex")
            return oci.core.models.LaunchInstanceDetails(
                compartment_id=TEN, availability_domain=ad, display_name=NAME, shape=shape,
                shape_config=oci.core.models.LaunchInstanceShapeConfigDetails(ocpus=1, memory_in_gbs=6) if flex else None,
                source_details=oci.core.models.InstanceSourceViaImageDetails(image_id=img.id, boot_volume_size_in_gbs=50),
                create_vnic_details=oci.core.models.CreateVnicDetails(subnet_id=sub.id, assign_public_ip=True),
                metadata={
                    "ssh_authorized_keys": (os.environ.get("RELAY_SSH_PUB") or (CRED / "oracle-relay-ssh.pub").read_text()).strip(),
                    "user_data": base64.b64encode((ROOT / "relay" / "cloud-init.yaml").read_bytes()).decode(),
                })
        # Both are Always Free: ARM A1 (1 OCPU/6 GB) and AMD E2.1.Micro (1/8 OCPU, 1 GB). Try them in turn.
        options = [build("VM.Standard.A1.Flex"), build("VM.Standard.E2.1.Micro")]
        n = 0
        while True:
            n += 1
            try:
                details = options[(n - 1) % len(options)]
                inst = comp.launch_instance(details).data
                log("LAUNCHED after", n, "tries")
                break
            except oci.exceptions.ServiceError as e:
                if e.status in (500, 429) or "capacity" in str(e.message).lower():
                    if ONCE and n >= 3:
                        log("no capacity yet, next scheduled run will retry")
                        return 0
                    log(f"try {n} {details.shape}: {e.status} {e.message[:80]} -> retry in {WAIT}s")
                    time.sleep(WAIT)
                    continue
                if e.status == 404 and len(options) > 1:  # shape not offered in this region
                    log(f"{details.shape} not available here, dropping it")
                    options.remove(details)
                    continue
                raise
            except (oci.exceptions.RequestException, OSError) as e:  # network blip: keep retrying
                log(f"try {n}: network {type(e).__name__} -> retry in {WAIT}s")
                time.sleep(WAIT)
    inst = oci.wait_until(comp, comp.get_instance(inst.id), "lifecycle_state", "RUNNING", max_wait_seconds=900).data
    att = comp.list_vnic_attachments(TEN, instance_id=inst.id).data[0]
    ip = net.get_vnic(att.vnic_id).data.public_ip
    log("RUNNING public IP", ip)
    if CRED.exists():
        (CRED / "oracle-relay-ip.txt").write_text(ip)
    print("RELAY_URL=https://cj.%s.sslip.io/v4/query" % ip)


if __name__ == "__main__":
    sys.exit(main())
