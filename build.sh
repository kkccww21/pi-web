#!/usr/bin/env bash
# pi-web 一键: stop 服务 -> build -> start 服务
#
# 新系统适配: 若 pi-web.service 未安装（没配自启动），脚本会自动安装 unit 并
# enable 开机自启；构建/运行默认用 bun，bun 缺失或版本不匹配时回退 node。
# bun 版本要求: 必须是当前最新版 ${BUN_VERSION}（见下方 BUN_VERSION 常量，
# bun upgrade 升级后重跑本脚本；版本不匹配时构建自动回退 node）。
#
# 直接 ./build.sh 即可——会自动交给 systemd-run 后台跑（system.slice），
# 敲完这条命令 SSH 马上就能关。
#   断线前看:    journalctl -u pi-web-rebuild -f
#   回来后查结果: journalctl -u pi-web-rebuild -e && systemctl status pi-web.service
#
# 例外: ./build.sh --foreground 在前台跑（看实时进度，但别关 SSH）
#
# 恢复语义: 构建失败/被中断（Ctrl-C、stop pi-web-rebuild）时，若 .next 未被
# 本次 build 改动，脚本会自动拉回旧构建并重启 pi-web.service（journal 有说明）；
# 若 .next 已被改动（可能是半截产物）则保持停止，避免加载坏产物。
set -euo pipefail

SELF="$(readlink -f "$0")"

# 还没在 systemd-run 里、且没要求前台 → 移交 systemd-run
if [ -z "${PI_WEB_BUILD_VIA_SYSTEMD:-}" ] && [ "${1:-}" != "--foreground" ]; then
  if systemctl is-active --quiet pi-web-rebuild; then
    echo "==> 已有 build 在跑（unit pi-web-rebuild）: journalctl -u pi-web-rebuild -f"
    exit 0
  fi
  echo "==> 交给 systemd-run 后台运行，SSH 可以关..."
  systemctl reset-failed pi-web-rebuild 2>/dev/null || true   # 清理上次失败残留的单元
  if ! systemd-run --unit=pi-web-rebuild -E PI_WEB_BUILD_VIA_SYSTEMD=1 /bin/bash "$SELF"; then
    echo "!! systemd-run 发起失败，回退前台执行（这条别关 SSH！）"
  else
    echo "==> 已在后台（unit pi-web-rebuild），现在可以关 SSH"
    echo "    回来后: journalctl -u pi-web-rebuild -e && systemctl status pi-web.service"
    exit 0
  fi
fi

cd "$(dirname "$SELF")"

# systemd-run 的默认 PATH 没有 nvm / ~/.bun，补上
if ! command -v node >/dev/null 2>&1; then
  for d in /root/.nvm/versions/node/*/bin; do
    [ -x "$d/node" ] && export PATH="$d:$PATH"
  done
fi
command -v node >/dev/null 2>&1 || { echo "!! 找不到 node" >&2; exit 1; }
if ! command -v bun >/dev/null 2>&1; then
  for d in "${HOME:-/root}/.bun/bin" /root/.bun/bin; do
    [ -x "$d/bun" ] && export PATH="$d:$PATH"
  done
fi
# 构建/运行默认用 bun（JSC 堆比 V8 省内存；NODE_OPTIONS 对 Bun 无效），
# 但必须是当前最新版本 BUN_VERSION；缺失或版本不符则回退 node。
# 升级后更新这个常量到新版号（https://github.com/oven-sh/bun/releases）。
BUN_VERSION=1.4.5
HAVE_BUN=0
if command -v bun >/dev/null 2>&1; then
  BUN_INSTALLED=$(bun --version)
  if [ "$BUN_INSTALLED" = "$BUN_VERSION" ]; then
    HAVE_BUN=1
  else
    echo "!! bun 版本 ${BUN_INSTALLED} 不是要求的最新 ${BUN_VERSION}，本次构建回退 node"
    echo "   升级: bun upgrade（升到 ${BUN_VERSION} 后重跑本脚本即用 bun）"
  fi
fi
# 服务端口取自 package.json 的 start 脚本（curl 探活要用），缺省 30141
PORT=$(node -p "const s=require('./package.json').scripts;const m=(s.start||'').match(/-p\\s*(\\d+)/);m?m[1]:'30141'" 2>/dev/null || echo 30141)

# ---- 服务单元自愈: 新系统没装 pi-web.service 时自动安装并设为开机自启
# 运行器跟构建器保持一致: HAVE_BUN=1 时 ExecStart 走 npm run start（bun），
# 否则 npm run start:node（node）
ensure_pi_web_service() {
  local unit=/etc/systemd/system/pi-web.service
  [ -f "$unit" ] && return 0
  echo "==> 检测到 pi-web.service 未安装，自动安装并设为开机自启..."
  local start_script bin_dir
  if [ "$HAVE_BUN" = 1 ]; then
    start_script=start
    bin_dir=$(dirname "$(command -v bun)")
  else
    start_script=start:node
    bin_dir=$(dirname "$(command -v node)")
  fi
  cat > "$unit" <<EOF
[Unit]
Description=Pi Web (pi coding agent web UI)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=$(pwd)
Environment=NODE_ENV=production
Environment=PATH=${bin_dir}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# 构建锁: build 进行中 start 时在此等待，避免加载半截 .next
ExecStartPre=-/usr/bin/flock /run/pi-web.building /bin/true
ExecStart=$(command -v npm) run ${start_script}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable pi-web.service
  echo "    pi-web.service 已安装并 enable（开机自启，npm run ${start_script}，端口 $PORT）"
}

# 锁: 防并发 build；build 期间手动 start pi-web.service 也不会崩（ExecStartPre 会等锁释放）
LOCK=/run/pi-web.building
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "!! 已有 build 在跑（$LOCK 被占用），退出" >&2
  exit 1
fi
trap 'rm -f "$LOCK"' EXIT

# ---- 失败/中断恢复：停服务前给 .next 拍快照；任何失败路径（构建非零退出、
#      Ctrl-C、systemctl stop pi-web-rebuild 整组 SIGTERM）都尝试恢复：
#      若 .next 未被本次 build 改写 → 旧构建完整，拉起服务避免把它撂倒；
#      若 .next 已被改写 → 可能半截，保持停止并明确告知。
PRE_STATE=/run/pi-web-build.pre
snapshot_pre_state() {
  # 在 systemctl stop 之前调用；.next 此刻是"上次成功构建"的状态
  if [ -f .next/BUILD_ID ]; then
    local b=$(cat .next/BUILD_ID 2>/dev/null || true)
    local m=$(stat -c '%Y' .next/BUILD_ID 2>/dev/null || echo "")
    printf '%s\n%s\n' "$b" "$m" > "$PRE_STATE" || true
  fi
}
restore_on_failure() {
  [ -f "$PRE_STATE" ] || { echo "    （无停服务前快照，无法判断 .next 状态，保持停止）" >&2; return; }
  local pre_b pre_m cur_b cur_m
  pre_b=$(sed -n 1p "$PRE_STATE" 2>/dev/null || true)
  pre_m=$(sed -n 2p "$PRE_STATE" 2>/dev/null || true)
  cur_b=$(cat .next/BUILD_ID 2>/dev/null || echo "")
  cur_m=$(stat -c '%Y' .next/BUILD_ID 2>/dev/null || echo "")
  if [ "$cur_b" = "$pre_b" ] && [ "$cur_m" = "$pre_m" ]; then
    echo "    .next 未被本次 build 改动 → 拉回旧构建，避免服务被撂倒" >&2
    systemctl start pi-web.service || echo "!! 启动失败，systemctl status pi-web.service 看原因" >&2
    sleep 3
    local code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/" || true)
    echo "    服务: $(systemctl is-active pi-web.service)（旧构建） HTTP /: ${code:-无响应}" >&2
    echo "    注意：跑的是旧构建，源码修复后重跑 ./build.sh 才会生效！" >&2
  else
    echo "    .next 已被本次 build 改动，可能是半截产物，pi-web.service 保持停止" >&2
  fi
}
trap 'rm -f "$LOCK"' EXIT
trap 'echo "!! build.sh 被中断"; restore_on_failure; exit 130' INT TERM

# ---- 临时扩容 swap：Turbopack build 峰值内存较大，
#      先把 /swapfile 扩到 4G，构建成功后缩回原大小；失败则保留 4G 给重试 ----
# 注意：必须先定义 LARGE_SWAP_GB/ORIG_SWAP_GB 再做磁盘检查（set -u 下提前引用会 unbound variable）
SWAP_FILE=/swapfile
LARGE_SWAP_GB=4
swapfile_gb() { stat -c %s "$SWAP_FILE" 2>/dev/null | awk '{printf "%d", $1/1073741824}'; }
ORIG_SWAP_GB=$(swapfile_gb || echo 0)
[ -n "$ORIG_SWAP_GB" ] || ORIG_SWAP_GB=0

echo "==> [0/4] 前置检查..."
ensure_pi_web_service
HEADROOM_GB=2   # build 期间 .next/cache 等产物可能的膨胀余量
tmp_need=$(( LARGE_SWAP_GB > ORIG_SWAP_GB ? LARGE_SWAP_GB - ORIG_SWAP_GB : 0 ))
need_gb=$(( tmp_need + HEADROOM_GB ))
avail_gb=$(df -k --output=avail / | tail -1 | awk '{printf "%d", $1/1024/1024}')
if [ "$avail_gb" -lt "$need_gb" ]; then
  echo "!! 磁盘不足: 可用 ${avail_gb}G < 需要 ${need_gb}G（swap ${ORIG_SWAP_GB}G->${LARGE_SWAP_GB}G 占 ${tmp_need}G + build 余量 ${HEADROOM_GB}G）" >&2
  echo "!! 清一下空间再试，例如: apt clean / rm -rf .next/cache / 大文件" >&2
  exit 1
fi
echo "    磁盘: 可用 ${avail_gb}G >= 需要 ${need_gb}G ✓"

resize_swapfile() {
  local target_gb=$1
  local cur_gb=$(swapfile_gb || echo 0)
  [ -z "$cur_gb" ] && cur_gb=0
  [ "$cur_gb" = "$target_gb" ] && { echo "    swap 已是 ${target_gb}G，跳过"; return 0; }
  echo "    swapfile: ${cur_gb}G -> ${target_gb}G"
  swapoff "$SWAP_FILE" 2>/dev/null || true      # 未启用/已关都算正常
  rm -f "$SWAP_FILE"
  if [ "$target_gb" -gt 0 ]; then
    if ! fallocate -l "${target_gb}G" "$SWAP_FILE"; then
      echo "!! fallocate 失败（磁盘空间不足?），无法扩容 swap" >&2; return 1
    fi
    chmod 600 "$SWAP_FILE"
    mkswap "$SWAP_FILE" >/dev/null
    if ! swapon "$SWAP_FILE"; then
      echo "!! swapon 失败，swap 不可用" >&2; return 1
    fi
  fi
  echo "    当前 swap: $(swapon --show=NAME,SIZE,USED | tr '\n' '|')"
  return 0
}

echo "==> [1/4] 停止 pi-web.service（释放内存给 build）..."
snapshot_pre_state
systemctl stop pi-web.service || {
  # stop 失败就别往下走了，服务还活着，构建只会抢内存
  echo "!! systemctl stop pi-web.service 失败，服务仍在运行，中止构建（.next 未动，可重跑）" >&2
  rm -f "$PRE_STATE" "$LOCK"
  exit 1
}

echo "==> [1.5/4] 扩容 swap 到 ${LARGE_SWAP_GB}G..."
if ! resize_swapfile "$LARGE_SWAP_GB"; then
  echo "!! 继续用原 swap 配置构建（可能很慢或 OOM）" >&2
fi

if [ "$HAVE_BUN" = 1 ]; then
  echo "==> [2/4] bun build（Bun ${BUN_VERSION} runtime + Turbopack，JSC 堆比 V8 省内存；NODE_OPTIONS 对 Bun 无效）..."
  # bun run build 走的是 shell，next 的 shebang 会回退 node；必须 --bun 直接用 Bun runtime 执行 next
  BUILD_CMD=(bun --bun node_modules/.bin/next build)
else
  echo "==> [2/4] npm run build:node（无可用 bun，回退 node + NODE_OPTIONS）..."
  BUILD_CMD=(npm run build:node)
fi
if "${BUILD_CMD[@]}"; then
  echo "==> [3/4] 构建成功，swap 缩回 ${ORIG_SWAP_GB}G..."
  resize_swapfile "$ORIG_SWAP_GB" || echo "!! swap 缩回失败，之后手动: swapoff $SWAP_FILE && rm $SWAP_FILE && fallocate -l ${ORIG_SWAP_GB}G $SWAP_FILE && chmod 600 $SWAP_FILE && mkswap $SWAP_FILE && swapon $SWAP_FILE" >&2
  echo "==> [4/4] 启动 pi-web.service ..."
  rm -f "$LOCK"   # 先解锁再启动，否则 ExecStartPre 会死等
  systemctl start pi-web.service
  sleep 3
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/" || true)
  rm -f "$PRE_STATE"
  echo "==> 完成 $(date)"
  echo "    服务: $(systemctl is-active pi-web.service)   HTTP /: ${code:-无响应}（401=密码门，正常）"
else
  echo "!! 构建失败。" >&2
  restore_on_failure
  echo "!! swap 保持 ${LARGE_SWAP_GB}G 供重试；成功后重跑 ./build.sh 会自动缩回 ${ORIG_SWAP_GB}G。" >&2
  echo "!! 修复后重跑 ./build.sh 即可。" >&2
  rm -f "$PRE_STATE"
  exit 1
fi
