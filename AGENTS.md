# Architecture rules

- Keep the Vite 7 compatibility plugin translating Start-generated `rolldownOptions` into `rollupOptions` before Nitro initializes and for every environment, and disable HTML-template autodetection; publication must render through Start's SSR entry rather than the empty root HTML template.