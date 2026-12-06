#!/bin/zsh
# 하루 한두 번 실행: 올해 공개활동 재수집 → 좌표 매칭 → 스냅샷·공유 이미지 → Vercel 프로덕션 배포
# cron 이나 launchd 에서 호출한다 (README의 "자동 갱신" 참고).
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "$(dirname "$0")/.." || exit 1
echo "=== $(date '+%Y-%m-%d %H:%M:%S') 시작"
npm run update || { echo "수집 실패: 배포하지 않음"; exit 1; }
npx vercel deploy --prod --yes 2>&1 | grep -E '"message"|rror' || { echo "배포 실패"; exit 1; }
echo "=== $(date '+%Y-%m-%d %H:%M:%S') 완료"
