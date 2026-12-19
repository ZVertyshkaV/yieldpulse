// Expo config-плагин: подключает официальный RuStore Review SDK (оценка и отзыв
// прямо из приложения, без перехода в браузер).
//
// Зачем плагин, а не готовый пакет:
//   официального пакета RuStore Review для React Native в npm нет — RuStore
//   раздаёт его только через свой gitflic. Для Expo проще и надёжнее взять
//   нативный Kotlin-артефакт ru.rustore.sdk:review и написать тонкий мост.
//
// Что делает:
//   1) добавляет maven-репозиторий RuStore в android/build.gradle;
//   2) создаёт нативный модуль RustoreReviewModule (Kotlin) и регистрирует его
//      в MainApplication;
//   3) копирует JS-обёртку в src/native/rustoreReview.ts (если её ещё нет).
//
// Идемпотентен: при повторном prebuild ничего не дублирует.

const fs = require('fs');
const path = require('path');

const { withAppBuildGradle, withDangerousMod, withMainApplication, withProjectBuildGradle } = require('@expo/config-plugins');

const RUSTORE_MAVEN = 'https://nexus-external.rustore.ru/repository/maven-rustore-exposed';
const REVIEW_VERSION = '7.0.0';

const KOTLIN_PACKAGE = 'com/vertyshka/trueyieldi/rustore';
const KOTLIN_DIR = `app/src/main/java/${KOTLIN_PACKAGE}`;

const KOTLIN_SOURCE = `package com.vertyshka.trueyieldi.rustore

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import ru.rustore.sdk.review.RuStoreReviewManagerFactory
import ru.rustore.sdk.review.model.ReviewInfo

/**
 * Мост между React Native и RuStore Review SDK.
 *
 * Схема: сначала requestReviewFlow() — он асинхронно готовит ReviewInfo,
 * потом launchReviewFlow(info) — показывает системную форму оценки.
 * Ошибки RuStore приходят строкой с префиксом, JS их разбирает сам.
 */
class RustoreReviewModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val manager by lazy { RuStoreReviewManagerFactory.create(reactContext) }

  // Последний полученный ReviewInfo: форма показывается по нему
  private var pending: ReviewInfo? = null

  override fun getName(): String = "RustoreReview"

  @ReactMethod
  fun requestReviewFlow(promise: Promise) {
    manager.requestReviewFlow()
      .addOnSuccessListener { info ->
        pending = info
        promise.resolve(true)
      }
      .addOnFailureListener { e ->
        promise.reject("RuStoreReview", e.message ?: e.javaClass.simpleName)
      }
  }

  @ReactMethod
  fun launchReviewFlow(promise: Promise) {
    val info = pending
    if (info == null) {
      promise.reject("RuStoreReview", "RuStoreInvalidReviewInfo")
      return
    }
    manager.launchReviewFlow(info)
      .addOnSuccessListener {
        pending = null
        promise.resolve(true)
      }
      .addOnFailureListener { e ->
        pending = null
        promise.reject("RuStoreReview", e.message ?: e.javaClass.simpleName)
      }
  }
}
`;

const KOTLIN_PACKAGE_SOURCE = `package com.vertyshka.trueyieldi.rustore

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class RustoreReviewPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(RustoreReviewModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

// JS-обёртка лежит в src/native/rustore.ts и правится руками — плагин её не трогает.
/** 1. maven-репозиторий RuStore и зависимость SDK */
const withGradle = (config) =>
  withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;

    if (!src.includes('maven-rustore-exposed')) {
      // Зависимости модуля не могут тянуть SDK из чужого репозитория — добавляем
      // отдельный блок repositories в app/build.gradle, если его нет.
      // Кладём в начало файла: блок android {} в Expo-шаблоне вложен и не
      // начинается с начала строки.
      src = `repositories {\n    maven { url '${RUSTORE_MAVEN}' }\n}\n\n${src}`;
    }

    if (!src.includes('ru.rustore.sdk:review')) {
      src = src.replace(
        /dependencies\s*\{/,
        `dependencies {
    implementation 'ru.rustore.sdk:review:${REVIEW_VERSION}'
`,
      );
    }

    cfg.modResults.contents = src;
    return cfg;
  });

/**
 * 1b. Тот же репозиторий в корневом build.gradle, ПЕРВЫМ в allprojects.
 * Иначе Gradle идёт по репозиториям по порядку и спотыкается о jitpack
 * (Read timed out) ещё до того, как дойдёт до maven-репозитория RuStore.
 */
const withRootRepo = (config) =>
  withProjectBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;

    if (!src.includes('maven-rustore-exposed')) {
      src = src.replace(
        /(allprojects\s*\{\s*repositories\s*\{)/,
        `$1\n    maven { url '${RUSTORE_MAVEN}' }`,
      );
    }

    cfg.modResults.contents = src;
    return cfg;
  });

/** 2. Kotlin-модуль и регистрация пакета в MainApplication */
const withMainApp = (config) =>
  withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;

    if (!src.includes('RustoreReviewPackage')) {
      // import добавляем рядом с остальными import com.facebook.react.*
      src = src.replace(
        /^(import com\.facebook\.react\.(?!.*RustoreReviewPackage).*)$/m,
        `$1\nimport com.vertyshka.trueyieldi.rustore.RustoreReviewPackage`,
      );

      // Экземпляр пакета в списке пакетов
      src = src.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(RustoreReviewPackage())`,
      );
    }

    cfg.modResults.contents = src;
    return cfg;
  });

/** 3. Файлы: Kotlin-исходники и JS-обёртка */
const withFiles = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const root = cfg.modRequest.projectRoot;
      const androidRoot = cfg.modRequest.platformProjectRoot;

      const kotlinDir = path.join(androidRoot, KOTLIN_DIR);
      fs.mkdirSync(kotlinDir, { recursive: true });
      fs.writeFileSync(path.join(kotlinDir, 'RustoreReviewModule.kt'), KOTLIN_SOURCE);
      fs.writeFileSync(path.join(kotlinDir, 'RustoreReviewPackage.kt'), KOTLIN_PACKAGE_SOURCE);

      return cfg;
    },
  ]);

module.exports = (config) => withRootRepo(withGradle(withMainApp(withFiles(config))));
