"""Summarize the system prompts the stub server received during a real run."""
import glob, json, sys
reqs = sorted(glob.glob(sys.argv[1] + '/request-*.json'), key=lambda p: int(p.rsplit('-', 1)[1].split('.')[0]))
systems = []
for p in reqs:
    msgs = json.load(open(p))['messages']
    sys_msg = next((m['content'] for m in msgs if m['role'] == 'system'), '')
    if isinstance(sys_msg, list):
        sys_msg = ''.join(part.get('text', '') for part in sys_msg)
    systems.append(sys_msg)
print(f'requests: {len(reqs)}')
for i, s in enumerate(systems, 1):
    start = s.find('## REPOSITORY MAP')
    block = s[start:] if start >= 0 else ''
    nxt = block.find('\n## ', 3)
    block = block[:nxt] if nxt > 0 else block
    print(f'request {i}: system prompt {len(s)} chars, repository map present: {start >= 0}, map block {len(block)} chars (~{len(block)//4} tokens)')
    if start >= 0 and i == 1:
        print('--- first lines of the map block ---')
        print('\n'.join(block.splitlines()[:8]))
        print('---')
if len(systems) > 1:
    print('system prompt identical across requests:', all(s == systems[0] for s in systems))
