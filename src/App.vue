<template>
  <router-view />
</template>

<style>
/* ============ 全局样式 ============ */
* { box-sizing: border-box; }
html, body, #app { margin: 0; padding: 0; width: 100%; height: 100%; }
body { font-family: 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', sans-serif; }

/* ============ 驾驶舱 CSS2D 标签（由 WindFarmScene 动态创建） ============ */
.turbine-label {
  font-size: 12px;
  letter-spacing: 1px;
  padding: 2px 8px;
  color: #d8f6ff;
  background: rgba(6, 24, 40, 0.72);
  border: 1px solid rgba(53, 224, 230, 0.45);
  border-radius: 2px;
  white-space: nowrap;
  text-shadow: 0 0 6px rgba(53, 224, 230, 0.6);
}
.turbine-label--fault { color: #ffb3ba; border-color: rgba(255, 77, 94, 0.6); text-shadow: 0 0 6px rgba(255, 77, 94, 0.8); }
.turbine-label--maintain { color: #ffd591; border-color: rgba(255, 176, 32, 0.6); }
.turbine-label--stop { color: #8ca0b3; border-color: rgba(140, 160, 179, 0.5); }

.farm-label {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: 10px;
  color: #acf1ff;
  text-shadow: 0 0 18px rgba(53, 224, 230, 0.8);
  border-bottom: 2px solid rgba(53, 224, 230, 0.5);
  padding-bottom: 6px;
  white-space: nowrap;
}

.substation-label {
  font-size: 13px;
  letter-spacing: 2px;
  color: #d8f6ff;
  padding: 3px 12px;
  background: rgba(30, 98, 141, 0.5);
  border: 1px solid rgba(172, 241, 255, 0.5);
  white-space: nowrap;
  text-shadow: 0 0 8px rgba(53, 224, 230, 0.7);
}
</style>
