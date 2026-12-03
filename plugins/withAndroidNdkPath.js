const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");
const {
  withAppBuildGradle,
  withDangerousMod,
  withProjectBuildGradle,
} = require("@expo/config-plugins");

const defaultWindowsNdkPath = "C:/ndk/27.1.12297006";

function getWindowsAndroidSdkPath() {
  const configuredSdkPath =
    process.env.GLYKO_ANDROID_SDK_PATH ||
    process.env.ANDROID_SDK_ROOT ||
    process.env.ANDROID_HOME;

  if (!configuredSdkPath) {
    throw new Error(
      "Android SDK path was not found. Set ANDROID_HOME, ANDROID_SDK_ROOT, or GLYKO_ANDROID_SDK_PATH."
    );
  }

  const sdkPath = path.resolve(configuredSdkPath);
  if (!fs.existsSync(sdkPath)) {
    throw new Error(`Glyko Android SDK was not found at ${sdkPath}`);
  }

  const sdkPathWithoutSpaces = sdkPath.includes(" ")
    ? execSync('for %I in ("%GLYKO_ANDROID_SDK_PATH%") do @echo %~sI', {
        encoding: "utf8",
        env: {
          ...process.env,
          GLYKO_ANDROID_SDK_PATH: sdkPath,
        },
      }).trim()
    : sdkPath;

  if (
    !sdkPathWithoutSpaces ||
    sdkPathWithoutSpaces.includes(" ") ||
    !fs.existsSync(sdkPathWithoutSpaces)
  ) {
    throw new Error(
      `Could not resolve an Android SDK path without spaces: ${sdkPath}`
    );
  }

  return sdkPathWithoutSpaces.replace(/\\/g, "/");
}

function withAndroidNdkPath(config) {
  if (process.platform !== "win32") {
    return config;
  }

  const configuredNdkPath =
    process.env.GLYKO_ANDROID_NDK_PATH || defaultWindowsNdkPath;
  if (configuredNdkPath.includes(" ")) {
    throw new Error(
      `Glyko Android NDK path must not contain spaces: ${configuredNdkPath}`
    );
  }

  const compilerPath = path.join(
    configuredNdkPath,
    "toolchains",
    "llvm",
    "prebuilt",
    "windows-x86_64",
    "bin",
    "clang++.exe"
  );

  if (!fs.existsSync(compilerPath)) {
    throw new Error(
      `Glyko Android NDK was not found at ${configuredNdkPath}. Set GLYKO_ANDROID_NDK_PATH to a valid NDK path.`
    );
  }

  const ndkPath = path.resolve(configuredNdkPath).replace(/\\/g, "/");
  const ndkPathAssignment = `rootProject.ext.ndkPath = ${JSON.stringify(ndkPath)}`;

  config = withProjectBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    const assignmentPattern = /^[ \t]*rootProject\.ext\.ndkPath\s*=.*$/m;

    if (assignmentPattern.test(contents)) {
      contents = contents.replace(assignmentPattern, ndkPathAssignment);
    } else {
      const insertionPoint = "allprojects {";
      if (!contents.includes(insertionPoint)) {
        throw new Error("Could not find allprojects block in android/build.gradle");
      }

      contents = contents.replace(
        insertionPoint,
        `${ndkPathAssignment}\n\n${insertionPoint}`
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    const ndkPathLine = "ndkPath rootProject.ext.ndkPath";

    if (!contents.includes(ndkPathLine)) {
      const ndkVersionLine = "    ndkVersion rootProject.ext.ndkVersion";
      if (!contents.includes(ndkVersionLine)) {
        throw new Error("Could not find ndkVersion in android/app/build.gradle");
      }

      contents = contents.replace(
        ndkVersionLine,
        `${ndkVersionLine}\n    ${ndkPathLine}`
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  config = withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const localPropertiesPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "local.properties"
      );
      let contents = fs.existsSync(localPropertiesPath)
        ? fs.readFileSync(localPropertiesPath, "utf8")
        : "";
      const sdkDirAssignment = `sdk.dir=${getWindowsAndroidSdkPath()}`;
      const sdkDirPattern = /^[ \t]*sdk\.dir[ \t]*=.*\r?$/m;

      if (sdkDirPattern.test(contents)) {
        contents = contents.replace(sdkDirPattern, sdkDirAssignment);
      } else {
        const newline = contents.includes("\r\n") ? "\r\n" : "\n";
        if (contents && !contents.endsWith("\n")) {
          contents += newline;
        }
        contents += `${sdkDirAssignment}${newline}`;
      }

      await fs.promises.writeFile(localPropertiesPath, contents, "utf8");
      return modConfig;
    },
  ]);

  return config;
}

module.exports = withAndroidNdkPath;
