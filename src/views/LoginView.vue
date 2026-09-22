<template>
  <div class="login">
    <div class="login__bg"></div>
    <form class="login__card" :class="{ shake }" @submit.prevent="submit">
      <div class="login__logo">⬡</div>
      <h1 class="login__title">风电智慧养护云平台</h1>
      <p class="login__subtitle">WIND POWER SMART MAINTENANCE CLOUD PLATFORM</p>

      <label class="field">
        <span class="field__icon">👤</span>
        <input v-model.trim="username" type="text" placeholder="用户名" autocomplete="username" maxlength="64" />
      </label>
      <label class="field">
        <span class="field__icon">🔒</span>
        <input v-model="password" type="password" placeholder="密码" autocomplete="current-password" maxlength="128" />
      </label>

      <div v-if="error" class="login__error">{{ error }}</div>

      <button class="login__btn" type="submit" :disabled="loading">
        {{ loading ? '登录中…' : '登 录' }}
      </button>
    </form>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { api } from '../api';

const username = ref('');
const password = ref('');
const error = ref('');
const loading = ref(false);
const shake = ref(false);

async function submit() {
  if (loading.value) return;
  if (!username.value || !password.value) {
    fail('请输入用户名和密码');
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const { status, data } = await api.login(username.value, password.value);
    if (status === 200) {
      // 登录成功后整体跳转，重置 SPA 状态并命中路由守卫
      const redirect = new URLSearchParams(location.search).get('redirect') || '/';
      location.href = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/';
      return;
    }
    fail(data?.error || '登录失败，请稍后重试');
  } catch {
    fail('网络异常，请稍后重试');
  } finally {
    loading.value = false;
  }
}

function fail(msg) {
  error.value = msg;
  shake.value = false;
  requestAnimationFrame(() => { shake.value = true; });
}
</script>

<style scoped>
.login { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: #050d18; overflow: hidden; }
.login__bg {
  position: absolute; inset: -20%;
  background:
    radial-gradient(ellipse 60% 45% at 50% 110%, rgba(22, 104, 220, 0.25), transparent 60%),
    radial-gradient(ellipse 40% 30% at 80% -10%, rgba(53, 198, 222, 0.12), transparent 60%);
}
.login__bg::after {
  content: ''; position: absolute; inset: 0;
  background-image:
    linear-gradient(rgba(53, 198, 222, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(53, 198, 222, 0.05) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 70% 60% at 50% 50%, #000 30%, transparent 75%);
}
.login__card {
  position: relative; width: 360px; padding: 36px 34px 30px;
  background: rgba(10, 24, 42, 0.86); border: 1px solid rgba(53, 198, 222, 0.22);
  border-radius: 12px; backdrop-filter: blur(10px);
  box-shadow: 0 0 40px rgba(22, 104, 220, 0.15), inset 0 0 30px rgba(53, 198, 222, 0.04);
  text-align: center;
}
.login__card.shake { animation: shake 0.4s; }
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-7px); } 50% { transform: translateX(6px); } 75% { transform: translateX(-4px); }
}
.login__logo {
  width: 46px; height: 46px; margin: 0 auto 10px; display: flex; align-items: center; justify-content: center;
  font-size: 22px; color: #fff; border-radius: 10px;
  background: linear-gradient(135deg, #1668dc, #35c6de);
  box-shadow: 0 0 18px rgba(53, 198, 222, 0.5);
}
.login__title { margin: 0; font-size: 19px; letter-spacing: 6px; color: #d6ecff; font-weight: 600; }
.login__subtitle { margin: 6px 0 24px; font-size: 9px; letter-spacing: 1.5px; color: rgba(140, 180, 215, 0.55); }

.field {
  display: flex; align-items: center; gap: 8px; margin-bottom: 14px;
  background: rgba(6, 16, 30, 0.75); border: 1px solid rgba(53, 198, 222, 0.2);
  border-radius: 8px; padding: 0 12px; transition: border-color 0.2s;
}
.field:focus-within { border-color: #35c6de; box-shadow: 0 0 10px rgba(53, 198, 222, 0.25); }
.field__icon { font-size: 13px; opacity: 0.7; }
.field input {
  flex: 1; height: 42px; background: transparent; border: none; outline: none;
  color: #d6ecff; font-size: 14px;
}
.field input::placeholder { color: rgba(140, 180, 215, 0.4); }

.login__error { margin: -4px 0 10px; font-size: 12px; color: #ff6b77; text-align: left; }
.login__btn {
  width: 100%; height: 42px; margin-top: 4px; border: none; border-radius: 8px; cursor: pointer;
  font-size: 15px; letter-spacing: 4px; color: #fff;
  background: linear-gradient(90deg, #1668dc, #1fa8c9);
  box-shadow: 0 4px 16px rgba(22, 104, 220, 0.35);
  transition: filter 0.2s;
}
.login__btn:hover { filter: brightness(1.12); }
.login__btn:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
