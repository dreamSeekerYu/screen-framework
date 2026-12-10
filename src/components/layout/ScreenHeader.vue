<template>
  <header class="screen-header">
    <!-- 左侧区域 -->
    <div class="screen-header__left">
      <h1 class="screen-title">{{ title }}</h1>
    </div>

    <!-- 中间副标题 -->
    <div class="screen-header__center">
      <span v-if="subtitle" class="screen-subtitle">{{ subtitle }}</span>
    </div>

    <!-- 右侧区域 -->
    <div class="screen-header__right">
      <slot name="right" />
      <TimeClock />
      <ThemeSwitch />
      <div class="fullscreen-btn" @click="toggleFullscreen" :title="isFullscreen ? '退出全屏' : '进入全屏'">
        <svg v-if="!isFullscreen" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
          <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
        </svg>
        <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
          <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
        </svg>
      </div>
    </div>
  </header>
</template>

<script setup>
import TimeClock from '@/components/common/TimeClock.vue'
import ThemeSwitch from '@/components/common/ThemeSwitch.vue'
import { useFullscreen } from '@/composables/useFullscreen'

defineProps({
  title: {
    type: String,
    default: '数据可视化大屏'
  },
  subtitle: {
    type: String,
    default: ''
  }
})

const { isFullscreen, toggleFullscreen } = useFullscreen()
</script>

<style scoped lang="scss">
.screen-header {
  position: relative;
  height: $header-height;
  display: flex;
  align-items: center;
  justify-content: space-between;
  // 水平安全边距由业务页根节点统一提供，保证标题与 KPI / 卡片左边界对齐
  padding: 0;
  // background: var(--color-bg-header);
  // border-bottom: 1px solid var(--color-border-light);

  // &::after {
  //   content: '';
  //   position: absolute;
  //   bottom: 0;
  //   left: 50%;
  //   transform: translateX(-50%);
  //   width: 60%;
  //   height: 2px;
  //   background: linear-gradient(90deg, transparent, var(--color-primary), transparent);
  // }

  &__left,
  &__right {
    flex: 1;
    display: flex;
    align-items: center;
  }

  &__right {
    justify-content: flex-end;
    gap: $spacing-md;
  }

  &__center {
    flex: 0 0 auto;
  }
}

.screen-title {
  font-size: 32px;
  font-weight: 700;
  color: var(--color-text-primary);
  letter-spacing: 4px;
}

.screen-subtitle {
  font-size: 15px;
  color: var(--color-text-secondary);
  letter-spacing: 1px;
  white-space: nowrap;
}

.fullscreen-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-light);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all 0.3s ease;

  &:hover {
    color: var(--color-primary);
    border-color: var(--color-primary);
    background: var(--color-bg-hover);
  }
}
</style>
