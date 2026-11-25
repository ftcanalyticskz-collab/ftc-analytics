# Deploy to Netlify.
#
# The auth token comes out of .env, not out of the machine's environment:
# the machine has NETLIFY_AUTH_TOKEN set to a line of Russian text rather
# than a token, and the CLI dies on it before it makes a single request
# ("Cannot convert argument to a ByteString"). The session variable is
# cleared first and then set from the file, so the junk never reaches the
# CLI. With no token in .env the CLI falls back to the OS keychain, which
# is how this worked before.
#
# The YouTube key is read out of the same file and written into the
# project's variables -- without it Media Hub finds nothing on the live
# site. No value is ever printed; only variable names are. No --context:
# variable scopes are a paid feature, and asking for one on a free team
# leaves the CLI waiting.
#
# ASCII only on purpose: Windows PowerShell 5.1 reads .ps1 files as ANSI,
# so anything else here comes back mangled and breaks the parser.

function Read-EnvValue([string]$name) {
    $hit = Select-String -Path '.env' -Pattern ('^' + $name + '=(.+)$') | Select-Object -First 1
    if ($hit) { return $hit.Matches[0].Groups[1].Value.Trim() }
    return ''
}

$env:NETLIFY_AUTH_TOKEN = ''

$token = Read-EnvValue 'NETLIFY_AUTH_TOKEN'
if ($token) {
    $env:NETLIFY_AUTH_TOKEN = $token
    Write-Host 'Using NETLIFY_AUTH_TOKEN from .env'
} else {
    Write-Host 'No NETLIFY_AUTH_TOKEN in .env -- falling back to the keychain.'
}

Write-Host '--- account ---'
npx --yes netlify-cli status
Write-Host ''

$key = Read-EnvValue 'YOUTUBE_API_KEY'
if ($key) {
    Write-Host 'Setting YOUTUBE_API_KEY on the project...'
    npx --yes netlify-cli env:set YOUTUBE_API_KEY $key --force
    Write-Host ''
} else {
    Write-Host 'No YOUTUBE_API_KEY in .env -- skipping.'
}

# --build runs the Netlify build pipeline, including the Next.js plugin,
# on this machine: without it the CLI only uploads the publish directory
# and the deployed site has no server functions at all. Running it here
# also keeps the team's build minutes untouched.
Write-Host '--- deploy ---'
npx --yes netlify-cli deploy --build --prod
