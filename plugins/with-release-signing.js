// Expo config plugin: wires release signing into android/app/build.gradle so
// expo prebuild --clean never loses it. No secrets are written to the repo:
// the generated Gradle code loads a keystore.properties file at build time from
//   $RELEASE_KEYSTORE_PROPERTIES  (env, preferred)  or  the plugin's propertiesPath option
// (~ or ~/ is expanded). Keys are matched by exact normalized name (case/underscore-insensitive):
//   storeFile, storePassword, keyAlias, keyPassword
// e.g. storeFile=... or STORE_FILE=... both work.
// A release build fails (GradleException) if the properties file, any of the 4 keys, or the
// keystore file is missing. Debug builds are unaffected.
const { withAppBuildGradle } = require('@expo/config-plugins');

const MARK = '// @with-release-signing';

module.exports = function withReleaseSigning(config, props = {}) {
  const defPath = props.propertiesPath || '';
  if (/['\\]/.test(defPath)) {
    throw new Error("with-release-signing: propertiesPath must not contain ' or \\");
  }
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;
    const loader = [
'',
MARK,
'def releaseSigningProps = new Properties()',
"def releaseSigningPath = System.getenv('RELEASE_KEYSTORE_PROPERTIES') ?: '" + defPath + "'",
"if (releaseSigningPath == '~' || releaseSigningPath.startsWith('~/')) releaseSigningPath = System.getProperty('user.home') + releaseSigningPath.substring(1)",
'def releaseSigningFile = releaseSigningPath ? new File(releaseSigningPath) : null',
'def releaseSigningLoaded = releaseSigningFile != null && releaseSigningFile.isFile()',
'if (releaseSigningLoaded) {',
'    releaseSigningFile.withInputStream { releaseSigningProps.load(it) }',
'}',
'def releaseSigningGet = { String name ->',
"    def e = releaseSigningProps.find { k, v -> k.toString().replace('_', '').toLowerCase() == name }",
'    def val = e?.value?.toString()?.trim()',
'    return val ? val : null',
'}',
"def releaseSigningExpand = { String p -> (p == '~' || p.startsWith('~/')) ? System.getProperty('user.home') + p.substring(1) : p }",
"def releaseSigningStore = releaseSigningGet('storefile')",
'def releaseSigningKeystore = null',
'if (releaseSigningStore != null) {',
'    def sf = releaseSigningExpand(releaseSigningStore)',
'    releaseSigningKeystore = new File(sf).isAbsolute() ? new File(sf) : file(sf)',
'}',
'def releaseSigningProblem = null',
'if (!releaseSigningLoaded) {',
'    releaseSigningProblem = "keystore.properties not found"',
'} else {',
"    def missing = ['storeFile': 'storefile', 'storePassword': 'storepassword', 'keyAlias': 'keyalias', 'keyPassword': 'keypassword'].findAll { k, n -> releaseSigningGet(n) == null }.keySet()",
'    if (!missing.isEmpty()) {',
'        releaseSigningProblem = "missing key(s): " + missing.join(", ")',
'    } else if (!releaseSigningKeystore.isFile()) {',
'        releaseSigningProblem = "keystore file from storeFile does not exist"',
'    }',
'}',
'def releaseSigningReady = releaseSigningProblem == null',
'// Release tasks fail fast; debug builds keep working without the upload key.',
'gradle.taskGraph.whenReady { graph ->',
'    if (!releaseSigningReady && graph.allTasks.any { it.name ==~ /(bundle|assemble|package|sign).*Release.*/ }) {',
'        throw new GradleException("with-release-signing: " + releaseSigningProblem + ". Release builds must be signed with the upload key.")',
'    }',
'}',
'',
    ].join('\n');
    g = g.replace(/\nandroid\s*\{/, loader + '\nandroid {');
    // add a release signingConfig next to debug
    g = g.replace(/signingConfigs\s*\{/, [
      'signingConfigs {',
      '        release {',
      '            if (releaseSigningReady) {',
      '                storeFile releaseSigningKeystore',
      "                storePassword releaseSigningGet('storepassword')",
      "                keyAlias releaseSigningGet('keyalias')",
      "                keyPassword releaseSigningGet('keypassword')",
      '            }',
      '        }'].join('\n'));
    // point the release buildType at it (the debug fallback only applies when no release task runs,
    // because release tasks throw above when signing is not ready)
    g = g.replace(/(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
      '$1signingConfig releaseSigningReady ? signingConfigs.release : signingConfigs.debug');
    cfg.modResults.contents = g;
    return cfg;
  });
};
