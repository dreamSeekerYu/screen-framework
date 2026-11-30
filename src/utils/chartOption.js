import { chartC } from './chartTheme.js'

/**
 * 柱内数值标签的通用配置。
 * @param {string} onColor 柱底对应的前景色（用 chartC.onSuccess / onWarning / onInfo 等），
 *                         保证深色主题下亮色柱上的数字依然可读。
 */
export const showLabel = (onColor = chartC.onPrimary) => ({
    label: {
        show: true,
        position: 'inside',
        color: onColor,
        formatter: function (params) {
            return params.value == 0 ? '' : params.value;
        }
    }
})
