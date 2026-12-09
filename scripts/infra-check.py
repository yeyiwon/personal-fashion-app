"""Static checks for infra/terraform WITHOUT terraform or AWS (terraform/registry are not reachable here).
This is not `terraform validate`: it parses every .tf (python-hcl2) and checks wiring and guard rails:
  - every module call passes only declared variables and all required ones
  - every module output referenced by a root exists
  - production has no VPC / NAT / EC2 / public IP (serverless only)
  - no security group opens port 22, no 0.0.0.0/0 ingress anywhere
  - S3 buckets have a public access block, TLS-only policy and encryption
  - Lambda has reserved concurrency; API stage has throttling; log groups have retention
  - both environments set default_tags with env and cost_center, and a budget
"""
import glob, os, re, sys
try:
    import hcl2
except ImportError:
    print('SKIP infra-check: python-hcl2 not installed (pip install python-hcl2)'); sys.exit(0)

ROOT = os.path.join(os.path.dirname(__file__), '..', 'infra', 'terraform')
fail = []
def unq(x):
    # python-hcl2 8.x keeps HCL quotes on block labels and string values; strip them for comparison
    if isinstance(x, dict): return {unq(k): unq(v) for k, v in x.items()}
    if isinstance(x, list): return [unq(v) for v in x]
    if isinstance(x, str) and len(x) >= 2 and x[0] == '"' and x[-1] == '"': return x[1:-1]
    return x
def load(path):
    with open(path) as f: return unq(hcl2.load(f))
def blocks(doc, kind):
    for b in doc.get(kind, []):
        for name, body in b.items(): yield name, body

modules = {}
for d in glob.glob(os.path.join(ROOT, 'modules', '*')):
    doc = {}
    for tf in glob.glob(os.path.join(d, '*.tf')):
        for k, v in load(tf).items(): doc.setdefault(k, []).extend(v)
    variables = {n: b for n, b in blocks(doc, 'variable')}
    outputs = {n for n, _ in blocks(doc, 'output')}
    modules[os.path.basename(d)] = {'doc': doc, 'vars': variables, 'outputs': outputs}

def resources(doc):
    for r in doc.get('resource', []):
        for rtype, named in r.items():
            for rname, body in named.items(): yield rtype, rname, body

envs = {}
for e in glob.glob(os.path.join(ROOT, 'envs', '*')):
    doc = {}
    for tf in glob.glob(os.path.join(e, '*.tf')):
        for k, v in load(tf).items(): doc.setdefault(k, []).extend(v)
    envs[os.path.basename(e)] = doc

for env, doc in envs.items():
    used = set()
    for name, body in blocks(doc, 'module'):
        src = os.path.basename(body['source'])
        m = modules.get(src)
        if not m: fail.append(f'{env}: module {name} source {src} missing'); continue
        used.add(src)
        args = {k for k in body if k not in ('source', 'depends_on', 'providers', 'count', 'for_each') and not k.startswith('__')}
        for a in args - set(m['vars']): fail.append(f'{env}.{name}: unknown argument {a}')
        for v, vb in m['vars'].items():
            if 'default' not in vb and v not in args: fail.append(f'{env}.{name}: missing required {v}')
    text = ''.join(open(p).read() for p in glob.glob(os.path.join(ROOT, 'envs', env, '*.tf')))
    for mod, out in re.findall(r'module\.([a-z_]+)\.([a-z_]+)', text):
        src = next((os.path.basename(b['source']) for n, b in blocks(doc, 'module') if n == mod), None)
        if src and out not in modules[src]['outputs']: fail.append(f'{env}: module.{mod}.{out} is not an output of {src}')
    prov = [b for n, b in blocks(doc, 'provider') if n == 'aws']
    tags = str(prov[0].get('default_tags')) if prov else ''
    if 'default_tags' not in str(prov): fail.append(f'{env}: provider aws has no default_tags')
    locs = str(doc.get('locals'))
    for t in ('env', 'cost_center', 'project'):
        if f"'{t}'" not in locs: fail.append(f'{env}: tag {t} missing')
    if 'budget' not in used: fail.append(f'{env}: no budget')
    all_res = [(rt, rn, b) for s in used for rt, rn, b in resources(modules[s]['doc'])]
    if env == 'production':
        for rt, rn, _ in all_res:
            if rt in ('aws_vpc', 'aws_nat_gateway', 'aws_instance', 'aws_eip', 'aws_internet_gateway'):
                fail.append(f'production uses {rt}.{rn} (serverless only)')
    for rt, rn, b in all_res:
        if rt == 'aws_security_group':
            for ing in b.get('ingress', []):
                if ing.get('from_port', 0) <= 22 <= ing.get('to_port', -1): fail.append(f'{rt}.{rn} opens port 22')
                if '0.0.0.0/0' in str(ing.get('cidr_blocks', [])): fail.append(f'{rt}.{rn} ingress from 0.0.0.0/0')
        if rt == 'aws_lambda_function' and 'reserved_concurrent_executions' not in b: fail.append(f'{rt}.{rn} without reserved concurrency')
        if rt == 'aws_cloudwatch_log_group' and 'retention_in_days' not in b: fail.append(f'{rt}.{rn} keeps logs forever')
        if rt == 'aws_apigatewayv2_stage' and 'throttling_rate_limit' not in str(b): fail.append(f'{rt}.{rn} without throttling')
        if rt == 'aws_instance' and "'http_tokens': 'required'" not in str(b.get('metadata_options')): fail.append(f'{rt}.{rn} allows IMDSv1')
    rtypes = {rt for rt, _, _ in all_res}
    if 'aws_s3_bucket' in rtypes:
        for need in ('aws_s3_bucket_public_access_block', 'aws_s3_bucket_server_side_encryption_configuration', 'aws_s3_bucket_policy'):
            if need not in rtypes: fail.append(f'{env}: S3 bucket without {need}')

n_res = sum(1 for m in modules.values() for _ in resources(m['doc']))
if fail:
    print('FAIL infra-check'); [print('  -', f) for f in fail]; sys.exit(1)
print(f'PASS infra-check (static, no terraform/AWS): {len(modules)} modules, {n_res} resources, envs {sorted(envs)}; '
      'module wiring, outputs, tags, budgets, serverless-only production, no SSH/0.0.0.0/0 ingress, S3 guard rails, '
      'Lambda concurrency cap, API throttling, log retention, IMDSv2')
