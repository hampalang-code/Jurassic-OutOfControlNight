#!/bin/bash
# 运行 E2E QA 脚本并汇总结果。
# 用法：
#   ./tests/e2e/run-all.sh                # 运行全部已存在脚本（probe 除外可选）
#   ./tests/e2e/run-all.sh smoke endings  # 只运行指定脚本
# 前置：dev server 运行于 http://127.0.0.1:5173/（或 preview 用于 preview-smoke）。
set -u
cd "$(dirname "$0")/../.." || exit 1
mkdir -p artifacts/qa/logs

if [ "$#" -gt 0 ]; then
  SCRIPTS=("$@")
else
  SCRIPTS=(probe smoke systems-ui systems-game endings playthrough-desktop playthrough-touch visual preview-smoke)
fi

FAILED=()
PASSED=()
SKIPPED=()
for name in "${SCRIPTS[@]}"; do
  script="tests/e2e/${name}.mjs"
  if [ ! -f "$script" ]; then
    echo "SKIP  $name (not found)"
    SKIPPED+=("$name")
    continue
  fi
  echo ""
  echo "=================================================================="
  echo "RUN   $name  ($(date +%H:%M:%S))"
  echo "=================================================================="
  ego-browser nodejs < "$script" > "artifacts/qa/logs/${name}.log" 2>&1
  code=$?
  # Show PASS/FAIL lines + summary + RESULT, keep full log on disk.
  grep -E '^(PASS|FAIL|WARN|==|RESULT|evidence:|error:|Error:|BOOT FAILED)' "artifacts/qa/logs/${name}.log" | tail -n 80
  if [ $code -eq 0 ]; then
    PASSED+=("$name")
  else
    echo "EXIT  $name -> code $code (full log: artifacts/qa/logs/${name}.log)"
    FAILED+=("$name")
  fi
done

echo ""
echo "=================================================================="
echo "SUMMARY  passed: ${#PASSED[@]}  failed: ${#FAILED[@]}  skipped: ${#SKIPPED[@]}"
[ ${#PASSED[@]} -gt 0 ] && echo "PASSED:  ${PASSED[*]}"
[ ${#FAILED[@]} -gt 0 ] && echo "FAILED:  ${FAILED[*]}"
[ ${#SKIPPED[@]} -gt 0 ] && echo "SKIPPED: ${SKIPPED[*]}"
echo "logs: artifacts/qa/logs/"
exit ${#FAILED[@]}
