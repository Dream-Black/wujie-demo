<template>
  <div class="aep-shell">
    <!-- 顶部条 -->
    <header class="aep-header">
      <span class="aep-logo">AEP</span>
      <div class="aep-header-right">
        <span class="aep-env">本地调试环境</span>
        <span class="aep-user">Dylan</span>
        <label class="aep-lang">
          <input type="checkbox" v-model="isZh" /> 中/EN
        </label>
      </div>
    </header>

    <!-- 主体区域：左侧菜单 + 右侧内容 -->
    <div class="aep-body">
      <!-- 左侧菜单 -->
      <aside class="aep-sidebar">
        <div class="sidebar-title">应用菜单</div>
        <div
          v-for="app in apps"
          :key="app.id"
          :class="['sidebar-item', { active: activeApp?.id === app.id }]"
          @click="switchApp(app)"
        >
          <span class="sidebar-icon">{{ app.icon }}</span>
          <span class="sidebar-label">{{ app.label }}</span>
        </div>
      </aside>

      <!-- 右侧内容区 -->
      <main class="aep-content">
        <!-- 欢迎页（未选中任何菜单） -->
        <div v-if="activeApp === null" class="home-page">
          <h2>欢迎使用 AEP 微前端调试主应用</h2>
          <p>从左侧菜单选择要调试的子应用页面。</p>
          <div class="info-box">
            <p><b>URL 路由说明：</b></p>
            <p>点击菜单后，地址栏会变为 <code>/microApp?appName=xxx&path=xxx&appId=xxx</code></p>
            <p>刷新页面后仍然保持当前选中状态。</p>
            <p>支持在 URL 上附加自定义业务参数（如 <code>&lineId=3110</code>），会透传给子应用。</p>
          </div>
        </div>

        <!-- 子应用挂载容器 -->
        <div
          v-show="activeApp !== null"
          ref="subAppContainer"
          id="sub-app-container"
          style="width:100%; height:100%;"
        ></div>
      </main>
    </div>

    <!-- 底部状态栏 -->
    <footer class="aep-footer">
      <span v-if="activeApp">
        应用: <b>{{ activeApp.appName }}</b> (ID: {{ activeApp.appId }})
        &nbsp;|&nbsp; 路由: <b>{{ currentPath }}</b>
      </span>
      <span v-else>未选择应用</span>
      &nbsp;|&nbsp; 语言: {{ locale }}
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { setupApp, startApp, destroyApp, bus } from 'wujie'

// -------- AEP 协议参数（固定的三个） --------
const AEP_PARAMS = ['appName', 'path', 'appId'] as const

// -------- 子应用菜单配置 --------
interface AppMenuItem {
  id: string
  label: string
  icon: string
  appName: string
  appId: number
  path: string
  url: string
}

const apps: AppMenuItem[] = [
  {
    id: 'ct-dashboard',
    label: 'CT 首页',
    icon: '📊',
    appName: 'CT-Visualization',
    appId: 1041,
    path: '/dashboard',
    url: 'http://localhost:3100',
  },
  {
    id: 'ct-ctflow',
    label: 'CT 工站统计',
    icon: '🔧',
    appName: 'CT-Visualization',
    appId: 1041,
    path: '/system/CtManage/ctCount',
    url: 'http://localhost:3100',
  },
  {
    id: 'ct-history',
    label: 'CT 历史查询',
    icon: '🧪',
    appName: 'CT-Visualization',
    appId: 1041,
    path: '/system/CtManage/ctHistory',
    url: 'http://localhost:3100',
  },
]

// -------- URL 解析 --------
function parseMicroAppUrl(): { appName: string; path: string; appId: number; bizParams: Record<string, string> } | null {
  const fullPath = window.location.pathname + window.location.search
  if (!fullPath.startsWith('/microApp')) return null

  const params = new URLSearchParams(window.location.search)
  const appName = params.get('appName')
  const path = params.get('path') ?? '/'
  const appId = parseInt(params.get('appId') ?? '', 10)

  if (!appName || isNaN(appId)) return null

  const bizParams: Record<string, string> = {}
  params.forEach((value, key) => {
    if (!(AEP_PARAMS as readonly string[]).includes(key)) {
      bizParams[key] = value
    }
  })

  return { appName, path, appId, bizParams }
}

function buildMicroAppUrl(app: AppMenuItem, extraParams?: Record<string, string>): string {
  const base = `${window.location.origin}/microApp`
  const p = new URLSearchParams({
    appName: app.appName,
    path: app.path,
    appId: String(app.appId),
  })
  if (extraParams) {
    Object.entries(extraParams).forEach(([k, v]) => p.set(k, v))
  }
  return `${base}?${p.toString()}`
}

// -------- 当前状态（由 URL 驱动） --------
const activeApp = ref<AppMenuItem | null>(null)
const currentPath = ref('/')
const bizParams = ref<Record<string, string>>({})
const subAppContainer = ref<HTMLElement | null>(null)

// 当前已加载的子应用名称（用于判断是否需要销毁重建）
let currentLoadedApp: string | null = null

function handleUrlChange() {
  const parsed = parseMicroAppUrl()
  if (parsed) {
    const matched = apps.find(a => a.appName === parsed.appName && a.path === parsed.path)
      ?? apps.find(a => a.appName === parsed.appName)
    if (matched) {
      activeApp.value = matched
      currentPath.value = parsed.path
      bizParams.value = parsed.bizParams
    }
  }
}

// -------- 模拟 AEP 传给子应用的数据 --------
const token = ref('mock-aep-token-' + Math.random().toString(36).slice(2, 10))
const isZh = ref(true)
const locale = computed(() => isZh.value ? 'zh' : 'en')

const userProfile = ref({
  accessToken: token.value,
  admin: true,
  agreeProtocol: 1,
  companyId: 1,
  departmentId: 10,
  departmentName: '制造部',
  expiryIn: 3600,
  login: true,
  nickname: 'Dylan',
  plantId: 1,
  plantName: '博世苏州工厂',
  teamId: 5,
  teamName: '前端团队',
  userId: 1001,
  username: 'dylan',
})

// 构建 props
function buildProps(app: AppMenuItem) {
  return {
    locale: locale.value,
    token: token.value,
    userProfile: userProfile.value,
    jump: (url: string, appParams: any, urlParams: any) => {
      console.log('[AEP] 子应用请求跳转:', url, appParams, urlParams)
    },
    microData: bizParams.value,
    path: app.path,
    appName: app.appName,
    appId: app.appId,
    state: {},
  }
}

// -------- 加载/切换子应用 --------
async function loadSubApp(app: AppMenuItem) {
  if (!subAppContainer.value) return

  // 如果已经加载了同一个菜单，不重复加载
  const instanceName = app.id
  if (currentLoadedApp === instanceName) return

  // 如果有已加载的子应用，先销毁
  if (currentLoadedApp) {
    console.log(`[AEP] 销毁子应用 ${currentLoadedApp}`)
    destroyApp(currentLoadedApp)
    currentLoadedApp = null
    // 清空容器
    subAppContainer.value.innerHTML = ''
  }

  console.log(`[AEP] 加载子应用 ${app.appName}，路径: ${app.path}`)

  // 注册子应用配置（不带 url，url 在 startApp 时传）
  setupApp({
    name: instanceName,
    props: buildProps(app),
  })

  try {
    // 启动子应用，url 带完整路径
    await startApp({
      name: instanceName,
      url: app.url + app.path,
      el: subAppContainer.value,
      sync: false,
    })
    currentLoadedApp = instanceName
    console.log(`[AEP] 子应用 ${instanceName} 启动完成`)
  } catch (e) {
    console.error(`[AEP] 子应用 ${instanceName} 启动失败:`, e)
  }
}

// -------- 菜单交互 --------
function switchApp(app: AppMenuItem) {
  activeApp.value = app
  currentPath.value = app.path
  bizParams.value = {}
  window.history.pushState({}, '', buildMicroAppUrl(app))
  nextTick(() => loadSubApp(app))
}

// -------- 生命周期 --------
onMounted(() => {
  handleUrlChange()
  // 如果 URL 有指定应用，直接加载
  if (activeApp.value) {
    nextTick(() => loadSubApp(activeApp.value!))
  }
})

onBeforeUnmount(() => {
  if (currentLoadedApp) {
    destroyApp(currentLoadedApp)
  }
})

// popstate 处理
window.addEventListener('popstate', () => {
  handleUrlChange()
  if (activeApp.value) {
    nextTick(() => loadSubApp(activeApp.value!))
  }
})
</script>

<style scoped>
.aep-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  font-family: 'Segoe UI', Arial, sans-serif;
  background: #f5f5f5;
}

/* ---- 顶部条 ---- */
.aep-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1a56db;
  color: #fff;
  padding: 0 20px;
  height: 48px;
  flex-shrink: 0;
}

.aep-logo {
  font-size: 16px;
  font-weight: bold;
  letter-spacing: 2px;
}

.aep-header-right {
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 13px;
}

.aep-env {
  background: rgba(255,255,255,0.15);
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 11px;
}

.aep-user { white-space: nowrap; }

.aep-lang {
  cursor: pointer;
  user-select: none;
  font-size: 12px;
}

/* ---- 主体：侧栏 + 内容 ---- */
.aep-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* ---- 左侧菜单 ---- */
.aep-sidebar {
  width: 200px;
  background: #fff;
  border-right: 1px solid #e0e4ea;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
}

.sidebar-title {
  padding: 14px 16px 10px;
  font-size: 12px;
  color: #999;
  text-transform: uppercase;
  letter-spacing: 1px;
  border-bottom: 1px solid #f0f0f0;
}

.sidebar-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  cursor: pointer;
  color: #444;
  font-size: 14px;
  transition: all 0.15s;
  border-left: 3px solid transparent;
}

.sidebar-item:hover {
  background: #f0f4ff;
  color: #1a56db;
}

.sidebar-item.active {
  background: #e8efff;
  color: #1a56db;
  font-weight: 600;
  border-left-color: #1a56db;
}

.sidebar-icon {
  font-size: 16px;
  width: 20px;
  text-align: center;
}

/* ---- 右侧内容区 ---- */
.aep-content {
  flex: 1;
  overflow: hidden;
  position: relative;
  background: #fff;
}

.home-page {
  padding: 40px;
  color: #333;
}

.info-box {
  background: #f0f4ff;
  border: 1px solid #c0cefe;
  border-radius: 8px;
  padding: 16px 20px;
  margin-top: 16px;
}

.info-box p {
  margin: 6px 0;
  font-size: 14px;
}

.info-box code {
  background: #e0e8f8;
  padding: 1px 6px;
  border-radius: 3px;
  font-size: 13px;
}

/* ---- 底部状态栏 ---- */
.aep-footer {
  height: 28px;
  background: #e8ecf0;
  border-top: 1px solid #d0d5dd;
  display: flex;
  align-items: center;
  padding: 0 20px;
  font-size: 12px;
  color: #888;
  flex-shrink: 0;
}
</style>
