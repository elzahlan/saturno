# Security policy

## Supported versions

Saturno is a small project with one release line. Fixes land on `main` and ship in the next version; older versions are not patched.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: open the [Security tab](https://github.com/elzahlan/saturno/security) of this repository and choose **Report a vulnerability**. Include:

- what the problem is and what an attacker could do with it
- the steps or a page that reproduces it
- your Saturno and Chrome versions

You will get a reply once the maintainer has looked at the report. When a fix is released you are credited in the changelog, unless you would rather not be.

## Scope

Saturno runs a content script on every page and holds the `tabs`, `scripting`, `downloads` and `sessions` permissions, so these are of particular interest:

- a web page triggering a Saturno action, or reading a capture, without the user's key press or click
- a web page reaching the extension's service worker or its storage
- anything that makes Saturno send data off the device (it is built to make no network requests at all)
