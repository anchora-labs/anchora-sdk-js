# Publishing @anchora/sdk to NPM

## Prerequisites

1. **NPM Account** - Create at https://www.npmjs.com/signup
2. **Organization Access** - Need access to `@anchora` organization on NPM
3. **Git Repository** - Code should be committed to GitHub

## Step-by-Step Publishing Guide

### Step 1: Test SDK Locally

```bash
cd /Users/vigneshwaran/Documents/github/anchora_vaas/sdk

# Install dependencies
npm install

# Test basic functionality
node examples/basic-usage.js
```

### Step 2: Update Version (if needed)

```bash
# For first publish, version is already 1.0.0
# For updates, use semantic versioning:
npm version patch  # 1.0.0 -> 1.0.1 (bug fixes)
npm version minor  # 1.0.0 -> 1.1.0 (new features)
npm version major  # 1.0.0 -> 2.0.0 (breaking changes)
```

### Step 3: Login to NPM

```bash
npm login
# Enter your NPM credentials:
# - Username
# - Password
# - Email
# - OTP (if 2FA enabled)
```

### Step 4: Verify Package Contents

```bash
# See what will be published
npm pack --dry-run

# This should show:
# - src/ directory
# - package.json
# - README.md
# - .npmignore
```

### Step 5: Publish to NPM

#### Option A: Publish as Public Package (Recommended)

```bash
npm publish --access public
```

#### Option B: Publish as Scoped Package

If `@anchora` organization doesn't exist, you'll need to create it first on npmjs.com, or publish under your own scope:

```bash
# Publish under your username
npm publish --access public
```

### Step 6: Verify Publication

```bash
# Check if package is live
npm view @anchora/sdk

# Try installing in a test project
mkdir test-sdk
cd test-sdk
npm init -y
npm install @anchora/sdk

# Test import
node -e "const { AnchoraClient } = require('@anchora/sdk'); console.log('SDK loaded successfully!');"
```

### Step 7: Create GitHub Release

```bash
cd /Users/vigneshwaran/Documents/github/anchora_vaas

# Tag the release
git tag -a sdk-v1.0.0 -m "Anchora SDK v1.0.0 - Initial Release"

# Push tag to GitHub
git push origin sdk-v1.0.0

# Create release on GitHub
# Go to: https://github.com/VigneshwaranBS/anchora_vaas/releases/new
# - Tag: sdk-v1.0.0
# - Title: Anchora SDK v1.0.0
# - Description: Initial release of Anchora JavaScript SDK
```

## Troubleshooting

### Error: Package name already exists

If `@anchora/sdk` is taken:

**Option 1:** Use your own scope
```bash
# Update package.json name to:
"name": "@yourusername/anchora-sdk"

# Then publish:
npm publish --access public
```

**Option 2:** Use different name
```bash
# Update package.json name to:
"name": "anchora-vaas-sdk"

# Then publish:
npm publish
```

### Error: Need organization access

If you don't have access to `@anchora` organization:

1. Create organization on NPM: https://www.npmjs.com/org/create
2. Or publish under your username (see above)

### Error: Authentication failed

```bash
# Logout and login again
npm logout
npm login
```

## After Publishing

### 1. Update Main README

Add installation instructions to main project README:

```markdown
## Installation

npm install @anchora/sdk
```

### 2. Announce Release

- Post on GitHub Discussions
- Update documentation
- Notify users

### 3. Monitor Downloads

Check package stats:
- https://www.npmjs.com/package/@anchora/sdk
- https://npm-stat.com/charts.html?package=@anchora/sdk

## Updating the SDK

When making updates:

```bash
cd sdk

# Make changes to code
# Update version
npm version patch

# Publish update
npm publish --access public

# Tag and push
git tag -a sdk-v1.0.1 -m "SDK v1.0.1 - Bug fixes"
git push origin sdk-v1.0.1
```

## NPM Package URL

After publishing, your package will be available at:
- **NPM:** https://www.npmjs.com/package/@anchora/sdk
- **Install:** `npm install @anchora/sdk`
- **Import:** `const { AnchoraClient } = require('@anchora/sdk');`

## Current Status

- ✅ Package structure ready
- ✅ TypeScript definitions included
- ✅ .npmignore configured
- ✅ Examples included
- ✅ README complete
- ⏳ Ready to publish!

## Quick Publish Commands

```bash
# Navigate to SDK directory
cd /Users/vigneshwaran/Documents/github/anchora_vaas/sdk

# Login to NPM (first time only)
npm login

# Publish
npm publish --access public

# Verify
npm view @anchora/sdk
```

**You're ready to publish! 🚀**
