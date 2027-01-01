#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
classes=$(mktemp -d)
trap 'rm -r "$classes"' EXIT
javac --release 17 -encoding UTF-8 -d "$classes" \
  android/app/src/main/java/app/xingjian/ledger/Payment.java tests/android/PaymentTest.java
java -cp "$classes" app.xingjian.ledger.PaymentTest
