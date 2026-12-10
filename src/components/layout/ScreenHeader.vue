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
      <WindowAction />
    </div>
  </header>
</template>

<script setup>
import TimeClock from '@/components/common/TimeClock.vue'
import ThemeSwitch from '@/components/common/ThemeSwitch.vue'
import WindowAction from '@/components/common/WindowAction.vue'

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
</style>
