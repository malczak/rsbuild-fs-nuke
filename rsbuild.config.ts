import { execSync } from "child_process";
import path from "path";

import { defineConfig } from "@rsbuild/core";
import { pluginLess } from "@rsbuild/plugin-less";
import { pluginReact } from "@rsbuild/plugin-react";
import { pluginSvgr } from "@rsbuild/plugin-svgr";
import tailwindcssPostcss from "@tailwindcss/postcss";
import { DefinePlugin } from "@rspack/core";
import autoprefixer from "autoprefixer";
import dotenvExtended from "dotenv-extended";
import dotenvParseVariables from "dotenv-parse-variables";
import moment from "moment";

import loadPaths from "./config/paths";

const endpoints = {
  lib: {
    config: {
      env: "lib",
    },
  },
  local: {
    config: {
      env: "local",
    },
  },
  develop: {
    config: {
      env: "develop",
    },
  },
  prod: {
    config: {
      env: "prod",
    },
  },
};

const commonConfig = {};

// ignore
function loadClientConfig(stage: string, env: Record<string, string>) {
  let config = dotenvExtended.load({
    errorOnMissing: true,
    assignToProcessEnv: false,
  });

  config = {
    ...dotenvParseVariables(config, {
      assignToProcessEnv: false,
    }),
    ...dotenvParseVariables(env, {
      assignToProcessEnv: false,
    }),
  };

  const processConfig = dotenvParseVariables(process.env, {
    assignToProcessEnv: false,
  });

  Object.keys(processConfig)
    .filter((key) => key.startsWith("CLIENT_"))
    .forEach((key) => {
      config[key.replace("CLIENT_", "").toUpperCase()] = processConfig[key];
    });

  try {
    const execToStr = (cmd: string) =>
      execSync(cmd).toString().replace(/\s+/g, "");
    const gitCommit =
      process.env.CI_COMMIT_SHA || execToStr('git log --format="%H" -n 1');
    const gitBranch =
      process.env.CI_COMMIT_REF_SLUG ||
      execToStr("git rev-parse --abbrev-ref HEAD");
    const version = (process.env.SENTRY_VERSION || gitCommit).trim();

    config.RELEASE = {
      version,
      tag: gitCommit,
      date: moment().format("L LT"),
      commit: gitCommit,
      branch: gitBranch,
      channel: process.env.RELEASE_CHANNEL || "stable",
    };
  } catch (error) {
    console.log(error);
  }

  const stageConfig =
    endpoints[stage as keyof typeof endpoints] || endpoints.local;

  return {
    ...config,
    ...commonConfig,
    ...(stageConfig.config || {}),
  };
}

export default defineConfig(() => {
  const stage =
    process.env.APP_ENV ||
    process.env.STAGE ||
    process.env.RSBUILD_STAGE ||
    "local";
  const paths = loadPaths(stage);
  const clientConfig = loadClientConfig(
    stage,
    process.env as Record<string, string>,
  );

  const manifestPath = path.resolve(
    paths.webpageSrc,
    "app/editor/manifest.json",
  );
  console.log("Manifest path:", manifestPath);
  return {
    mode: stage === "production" ? "production" : "development",
    output: {
      cleanDistPath: true,
      assetPrefix: "/js/editor/",
      distPath: {
        root: stage === "production" ? "../webpage/public/js/editor/" : "/", // <----- NUKING THE WHOLE FS
        js: "/js/editor/",
        jsAsync: "",
        css: "",
        cssAsync: "",
      },
      filename: {
        js: "[chunkhash]-[contenthash:10].js",
        css: "[chunkhash]-[contenthash:10].css",
      },
      publicPath: {
        root: stage === "production" ? "/js/editor/" : "/",
      },
      manifest: {
        filename: manifestPath,
        prefix: false,
      },
    },
    plugins: [pluginReact(), pluginSvgr(), pluginLess()],
    dev: {
      assetPrefix: "/js/editor/",
      writeToDisk: true,
      progressBar: true,
    },
    html:
      stage !== "production"
        ? {
            template: paths.appHtml,
            templateParameters: {
              production: false,
            },
          }
        : undefined,
    tools: {
      htmlPlugin: stage === "production" ? false : true,
      postcss: (_config, { addPlugins }) => {
        addPlugins([
          tailwindcssPostcss({
            config: path.resolve(__dirname, "tailwind.config.js"),
          }),
          autoprefixer,
        ]);
      },
      rspack: (config) => {
        config.plugins ||= [];
        config.plugins.push(
          new DefinePlugin({
            Env: {
              config: JSON.stringify(clientConfig),
            },
            "process.env": {
              BROWSER: JSON.stringify(true),
            },
          }),
        );

        config.module ||= {};
        config.module.rules ||= [];
        config.module.rules.push({
          test: /worker-min\.js$/,
          type: "asset/source",
        });

        return config;
      },
    },
  };
});
