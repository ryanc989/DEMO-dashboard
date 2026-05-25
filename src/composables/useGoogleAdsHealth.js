import { computed } from 'vue'

const LIGHT_ORDER = { red: 3, yellow: 2, green: 1, gray: 0 }

function worstLight(...lights) {
  return lights.reduce((worst, l) => LIGHT_ORDER[l] > LIGHT_ORDER[worst] ? l : worst, 'gray')
}

function computeLight(delta, metric) {
  if (delta === null) return 'gray'
  switch (metric) {
    case 'spend':
      return Math.abs(delta) <= 25 ? 'green' : Math.abs(delta) > 50 ? 'red' : 'yellow'
    case 'CPM':
      return delta <= 20 ? 'green' : delta > 45 ? 'red' : 'yellow'
    case 'CTR':
      return delta >= -15 ? 'green' : delta < -30 ? 'red' : 'yellow'
    case 'CPC':
      return delta <= 20 ? 'green' : delta > 50 ? 'red' : 'yellow'
    case 'CPA':
      return delta <= 20 ? 'green' : delta > 50 ? 'red' : 'yellow'
    case 'ROAS':
      return delta >= -15 ? 'green' : delta < -35 ? 'red' : 'yellow'
    case 'conversions':
      return delta >= -15 ? 'green' : delta < -40 ? 'red' : 'yellow'
    default:
      return 'gray'
  }
}

function buildLights(delta) {
  const reach      = worstLight(computeLight(delta.CPM, 'CPM'), computeLight(delta.CTR, 'CTR'))
  const click      = computeLight(delta.CPC, 'CPC')
  const conversion = worstLight(computeLight(delta.CPA, 'CPA'), computeLight(delta.轉換次數, 'conversions'))
  const roas       = computeLight(delta.ROAS, 'ROAS')
  const overall    = worstLight(reach, click, conversion, roas)
  return {
    overall,
    lights: {
      reach:      { light: reach,      label: '觸及效率', metrics: 'CPM / CTR' },
      click:      { light: click,      label: '點擊品質', metrics: 'CPC' },
      conversion: { light: conversion, label: '轉換效率', metrics: 'CPA / 轉換次數' },
      roas:       { light: roas,       label: 'ROAS',     metrics: 'ROAS', isReference: true },
    },
  }
}

function fmtAnomaly(label, delta) {
  const arrow = delta >= 0 ? '↑' : '↓'
  return `${label} 較上期 ${arrow}${Math.abs(delta).toFixed(0)}%`
}

export function useGoogleAdsHealth(campaignsWithDelta) {
  const campaignHealthList = computed(() =>
    campaignsWithDelta.value.map(c => ({
      ...c,
      health: buildLights(c._delta),
    }))
  )

  const accountHealthList = computed(() => {
    const accMap = new Map()
    for (const c of campaignHealthList.value) {
      const name = c.帳號名稱
      if (!accMap.has(name)) {
        accMap.set(name, {
          帳號名稱: name,
          花費: 0,
          _delta花費: c._delta.花費,
          lightsArr: [],
          campaigns: [],
        })
      }
      const e = accMap.get(name)
      e.花費 += c.花費
      e.lightsArr.push(c.health.lights)
      e.campaigns.push(c)
    }

    const rows = []
    for (const [, e] of accMap) {
      const reach      = worstLight(...e.lightsArr.map(l => l.reach.light))
      const click      = worstLight(...e.lightsArr.map(l => l.click.light))
      const conversion = worstLight(...e.lightsArr.map(l => l.conversion.light))
      const roas       = worstLight(...e.lightsArr.map(l => l.roas.light))
      const overall    = worstLight(reach, click, conversion, roas)
      rows.push({
        帳號名稱: e.帳號名稱,
        花費: e.花費,
        _delta花費: e._delta花費,
        overall,
        lights: {
          reach:      { light: reach },
          click:      { light: click },
          conversion: { light: conversion },
          roas:       { light: roas },
        },
        campaignCount: e.campaigns.length,
        redCount:    e.campaigns.filter(c => c.health.overall === 'red').length,
        yellowCount: e.campaigns.filter(c => c.health.overall === 'yellow').length,
      })
    }
    return rows.sort((a, b) => b.花費 - a.花費)
  })

  const anomalies = computed(() => {
    const result = []
    for (const c of campaignHealthList.value) {
      if (c.花費 <= 500) continue
      const d = c._delta
      const h = c.health.lights

      const checks = [
        { light: h.reach.light,      type: '觸及異常',  entries: [
            { label: 'CPM',  delta: d.CPM },
            { label: 'CTR',  delta: d.CTR },
          ]},
        { light: h.click.light,      type: '點擊下滑',  entries: [
            { label: 'CPC',  delta: d.CPC },
          ]},
        { light: h.conversion.light, type: '轉換惡化',  entries: [
            { label: 'CPA',    delta: d.CPA },
            { label: '轉換次數', delta: d.轉換次數 },
          ]},
        { light: h.roas.light,       type: 'ROAS下降',  entries: [
            { label: 'ROAS', delta: d.ROAS },
          ]},
      ]

      for (const { light, type, entries } of checks) {
        if (light !== 'red' && light !== 'yellow') continue
        const validEntry = entries.find(en => en.delta !== null)
        if (!validEntry) continue
        result.push({
          廣告活動名稱: c.廣告活動名稱,
          帳號名稱: c.帳號名稱,
          type,
          message: fmtAnomaly(validEntry.label, validEntry.delta),
          severity: light === 'red' ? 'critical' : 'warning',
        })
      }

      const spendLight = computeLight(d.花費, 'spend')
      if ((spendLight === 'red' || spendLight === 'yellow') && d.花費 !== null) {
        result.push({
          廣告活動名稱: c.廣告活動名稱,
          帳號名稱: c.帳號名稱,
          type: '花費異常',
          message: fmtAnomaly('花費', d.花費),
          severity: spendLight === 'red' ? 'critical' : 'warning',
        })
      }
    }
    return result
  })

  return {
    campaignHealthList,
    accountHealthList,
    anomalies,
  }
}
