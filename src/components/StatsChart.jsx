import { useMemo } from 'react'
import ReactECharts from 'echarts-for-react'

export default function StatsChart({ workouts }) {
  const option = useMemo(() => {
    // 按日汇总容量
    const dailyMap = {}
    workouts.forEach(w => {
      const day = w.date.slice(0, 10)
      dailyMap[day] = (dailyMap[day] || 0) + w.volume
    })
    const days = Object.keys(dailyMap).sort()
    const values = days.map(d => Math.round(dailyMap[d]))

    return {
      backgroundColor: 'transparent',
      grid: { top: 10, right: 20, bottom: 20, left: 50 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(20,20,20,0.95)',
        borderColor: '#D4AF37',
        textStyle: { color: '#E0E0E0', fontSize: 12, fontFamily: 'JetBrains Mono' },
        formatter: (params) => {
          const p = params[0]
          return `<div style="font-family:var(--font-serif);margin-bottom:4px;color:#888">${p.axisValue}</div>
                  <span style="color:#D4AF37;font-size:16px;font-weight:700">${p.value.toLocaleString()}</span> kg`
        },
      },
      xAxis: {
        type: 'category',
        data: days,
        axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#666',
          fontSize: 10,
          fontFamily: 'JetBrains Mono',
          formatter: (v) => v.slice(5),
        },
      },
      yAxis: {
        type: 'value',
        name: '容量 (kg)',
        nameTextStyle: { color: '#666', fontSize: 10, fontFamily: 'Noto Serif SC' },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.04)' } },
        axisLabel: {
          color: '#666',
          fontSize: 10,
          fontFamily: 'JetBrains Mono',
          formatter: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v,
        },
      },
      series: [{
        type: 'bar',
        data: values,
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
        },
        emphasis: {
          itemStyle: { color: '#F0D060' },
        },
      }],
    }
  }, [workouts])

  // Dynamic color workaround for imported echarts
  const barColor = {
    type: 'linear',
    x: 0, y: 0, x2: 0, y2: 1,
    colorStops: [
      { offset: 0, color: 'rgba(212,175,55,0.8)' },
      { offset: 1, color: 'rgba(212,175,55,0.15)' },
    ],
  }

  if (option.series && option.series[0]) {
    option.series[0].itemStyle.color = barColor
  }

  return (
    <div style={{
      background: 'rgba(255,255,255,0.02)',
      borderRadius: 6,
      border: '1px solid var(--border-subtle)',
      padding: '12px 8px',
    }}>
      <h3 style={{
        fontFamily: 'var(--font-serif)',
        fontSize: 14,
        color: 'var(--gold)',
        marginBottom: 4,
        paddingLeft: 8,
        letterSpacing: '0.1em',
      }}>
        修行趋势
      </h3>
      <ReactECharts
        option={option}
        style={{ height: 200 }}
        opts={{ renderer: 'canvas' }}
      />
    </div>
  )
}
