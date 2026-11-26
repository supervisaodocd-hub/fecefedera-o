import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
	index('routes/home.tsx'),
	route('login', 'routes/login.tsx'),
	route('sistema', 'routes/system.tsx'),
	route('avanco/share/:token', 'routes/avanco.share.tsx'),
	route('sitemap.xml', 'routes/sitemap.xml.ts'),
	route('robots.txt', 'routes/robots.txt.ts'),
	route('api/health', 'routes/api.health.ts'),
	route('api/cd/audit', 'routes/api.cd.audit.ts'),
	route('api/bank-config', 'routes/api.bank-config.ts'),
	route('api/*', 'routes/api.$.ts'),
] satisfies RouteConfig;
