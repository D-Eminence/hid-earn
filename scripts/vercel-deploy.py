"""Deploy the built frontend. Credentials are read from hidden stdin, never saved."""
import argparse
import getpass
import json
import os
import pathlib
import subprocess
import urllib.request
import urllib.error

parser = argparse.ArgumentParser()
parser.add_argument('action', choices=['inspect', 'deploy'])
parser.add_argument('--scope')
args = parser.parse_args()
token = getpass.getpass('Vercel access token (hidden): ')
root = pathlib.Path(__file__).resolve().parent.parent

if args.action == 'inspect':
    for endpoint in ['v2/user', 'v2/teams']:
        request = urllib.request.Request('https://api.vercel.com/' + endpoint, headers={'Authorization': 'Bearer ' + token})
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                data = json.load(response)
            if endpoint.endswith('user'):
                user = data.get('user', {})
                print(json.dumps({'account': user.get('username'), 'id': user.get('id')}))
            else:
                print(json.dumps({'teams': [{'id': t.get('id'), 'slug': t.get('slug'), 'name': t.get('name')} for t in data.get('teams', [])]}))
        except urllib.error.HTTPError as error:
            print(json.dumps({'endpoint': endpoint, 'status': error.code, 'message': error.read().decode().replace(token, '[redacted]')}))
            raise SystemExit(1)
else:
    # Upload only the verified static build, never backend code, local settings or credentials.
    cli = pathlib.Path(os.environ['LOCALAPPDATA']) / 'npm-cache/_npx/67eb4586ca667318/node_modules/vercel/dist/index.js'
    command = ['node', str(cli), 'deploy', '--yes', '--prod', '--name', 'health-id-partner-hub', '--token', token]
    if args.scope:
        command.extend(['--scope', args.scope])
    result = subprocess.run(command, cwd=root / 'dist', stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
    print(result.stdout.replace(token, '[redacted]'))
    raise SystemExit(result.returncode)
