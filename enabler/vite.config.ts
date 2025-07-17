import { resolve } from "path";
import { defineConfig, loadEnv } from "vite";
import cssInjectedByJsPlugin from "vite-plugin-css-injected-by-js";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "");

	return {
		plugins: [
			cssInjectedByJsPlugin({
				injectCodeFunction: function injectCodeCustomRunTimeFunction(
					cssCode: string,
					options,
				) {
					try {
						if (typeof document !== "undefined") {
							const elementStyle = document.createElement("style");
							// this attribute will allow the client application using this connector to
							// identify the style tag and remove it if needed for cleanup purposes
							elementStyle.setAttribute("data-ctc-connector-styles", "");
							for (const attribute in options.attributes) {
								elementStyle.setAttribute(
									attribute,
									options.attributes[attribute],
								);
							}
							elementStyle.appendChild(document.createTextNode(cssCode));
							document.head.appendChild(elementStyle);
						}
					} catch (e) {
						console.error("vite-plugin-css-injected-by-js", e);
					}
				},
			}),
			tailwindcss(),
		],
		server: {
			allowedHosts: [env.VITE_ALLOWED_HOST],
		},
		build: {
			outDir: resolve(__dirname, "public"),
			lib: {
				entry: resolve(__dirname, "src/main.ts"),
				name: "Connector",
				formats: ["es", "umd"],
				// the proper extensions will be added
				fileName: (format) => `connector-enabler.${format}.js`,
			},
		},
		test: {
			environment: 'node',
			setupFiles: ['./test/vitest.setup.ts'],
			globals: true,
			coverage: {
				reporter: ['text', 'json', 'html'],
				exclude: [
					'node_modules/',
					'test/',
					'dist/',
					'public/',
				],
			},
		},
	};
});
