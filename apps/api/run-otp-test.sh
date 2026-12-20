#!/bin/bash
# OTP Flow Test Script
# Run from: apps/api/
# Usage:  cd apps/api && bash run-otp-test.sh
set -e

cd "$(dirname "$0")"
echo ""
echo "══════════════════════════════════════════════════════"
echo "  RUNNING OTP + DELIVERY FLOW TEST"
echo "══════════════════════════════════════════════════════"
echo ""

npx tsx src/test-otp-flow.ts
