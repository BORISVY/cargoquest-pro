# Architecture rules

- Keep the Vite 7 compatibility plugin translating Start-generated `rolldownOptions` into `rollupOptions` for every environment; newer Start releases otherwise omit browser and SSR entries during publication.