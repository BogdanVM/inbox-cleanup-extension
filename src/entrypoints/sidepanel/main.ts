import { createApp } from 'vue';
import App from '@/app/core/components/App.vue';
import { appDependencies } from '@/app/core/plugins/app-dependencies.plugin';
import '@/app/core/styles/app.css';

createApp(App).use(appDependencies).mount('#app');
