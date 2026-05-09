/**
 * 训练容量计算
 * Volume = Weight × Sets × Reps × Coefficient
 * 自由器械系数 1.2，固定器械系数 1.0
 */
export const EQUIPMENT_COEFFICIENTS = {
  free: 1.2,
  machine: 1.0,
}

export function calculateVolume(weight, sets, reps, equipment) {
  const coefficient = EQUIPMENT_COEFFICIENTS[equipment] || 1.0
  return weight * sets * reps * coefficient
}

/**
 * 检查是否触发 PR
 * @param {number} currentVolume - 当前训练容量
 * @param {object} historyPR - { maxVolume, date } 历史最大
 * @returns {{ isPR: boolean, isNewRecord: boolean, growthPercent: number }}
 */
export function checkPR(currentVolume, historyPR) {
  if (!historyPR || historyPR.maxVolume === undefined) {
    return { isPR: true, isNewRecord: true, growthPercent: 100 }
  }
  const growth = ((currentVolume - historyPR.maxVolume) / historyPR.maxVolume) * 100
  const isNewRecord = currentVolume > historyPR.maxVolume
  return {
    isPR: isNewRecord,
    isNewRecord,
    growthPercent: Math.round(growth * 10) / 10,
  }
}

export const BODY_PARTS = [
  { key: 'chest', label: '胸部', color: '#E74C3C' },
  { key: 'back', label: '背部', color: '#3498DB' },
  { key: 'shoulders', label: '肩部', color: '#F39C12' },
  { key: 'arms', label: '手臂', color: '#9B59B6' },
  { key: 'legs', label: '腿部', color: '#2ECC71' },
  { key: 'core', label: '核心', color: '#1ABC9C' },
]

export const EQUIPMENT_TYPES = [
  { key: 'free', label: '自由器械', icon: '🏋️' },
  { key: 'machine', label: '固定器械', icon: '🏗️' },
]

// 每个部位的具体训练动作
export const EXERCISES = {
  chest: [
    { key: 'barbell_bench', label: '杠铃卧推', equipment: 'free' },
    { key: 'dumbbell_bench', label: '哑铃卧推', equipment: 'free' },
    { key: 'cable_fly', label: '飞鸟夹胸', equipment: 'machine' },
    { key: 'machine_incline', label: '固定器械上斜卧推', equipment: 'machine' },
    { key: 'barbell_incline', label: '杠铃上斜卧推', equipment: 'free' },
  ],
  back: [
    { key: 'pull_up', label: '引体向上', equipment: 'free' },
    { key: 'straight_bar_pushdown', label: '直杠下压', equipment: 'machine' },
    { key: 'single_arm_row', label: '单臂绳索划船', equipment: 'machine' },
    { key: 'neutral_grip_row', label: '对握绳索划船', equipment: 'machine' },
    { key: 'lat_pulldown', label: '高位下拉', equipment: 'machine' },
  ],
  arms: [
    { key: 'barbell_curl', label: '二头杠铃弯举', equipment: 'free' },
    { key: 'tricep_pushdown', label: '三头直臂下压', equipment: 'machine' },
  ],
  legs: [
    { key: 'adductor', label: '内收机', equipment: 'machine' },
    { key: 'single_leg_rdl', label: '单腿哑铃硬拉', equipment: 'free' },
    { key: 'lunge', label: '弓步蹲', equipment: 'free' },
    { key: 'squat', label: '深蹲', equipment: 'free' },
    { key: 'lunge_rotation', label: '弓步旋转', equipment: 'free' },
  ],
  shoulders: [
    { key: 'overhead_press', label: '实力推', equipment: 'free' },
    { key: 'machine_fly', label: '器械飞鸟', equipment: 'machine' },
    { key: 'reverse_fly', label: '坐姿反飞鸟', equipment: 'machine' },
  ],
  core: [
    { key: 'crunch', label: '卷腹', equipment: 'free' },
    { key: 'leg_raise', label: '举腿', equipment: 'free' },
    { key: 'plank', label: '平板支撑', equipment: 'free' },
  ],
}
