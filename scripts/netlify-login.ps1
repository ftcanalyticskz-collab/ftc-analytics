# Sign in to Netlify.
#
# NETLIFY_AUTH_TOKEN is cleared first: the machine has that name set to a
# line of Russian text rather than a token, and the CLI dies on it before
# it makes a single request.
#
# A browser opens -- press "Authorize". You can close it as soon as the
# terminal says "You are now logged in".
#
# ASCII only: Windows PowerShell 5.1 reads .ps1 as ANSI.

$env:NETLIFY_AUTH_TOKEN = ''
npx --yes netlify login
