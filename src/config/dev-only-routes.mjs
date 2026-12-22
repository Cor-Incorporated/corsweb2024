/**
 * 開発中（astro dev）だけ開けるページ。本番と preview の build には入れない。
 * /styleguide は色と文字の見本で、読み手に見せるページではないため（公開中は 200 で開けた）。
 */
export const devOnlyRoutes = {
  name: 'dev-only-routes',
  hooks: {
    'astro:config:setup'({ command, injectRoute }) {
      if (command !== 'dev') return;
      injectRoute({
        pattern: '/styleguide',
        entrypoint: './src/components/dev/StyleguidePage.astro',
        prerender: true,
      });
    },
  },
};
