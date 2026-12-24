// 把网页构建结果装进安卓工程并打包。需要 JDK 21 和 Android SDK 36（JAVA_HOME、ANDROID_HOME）。
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const www = 'android/app/src/main/assets/www'
rmSync(www, { recursive: true, force: true })
// 离线缓存脚本只给网页版用，安装包里的文件本来就在本机
cpSync('dist', www, { recursive: true, filter: (f) => !f.endsWith('sw.js') })
execFileSync('./gradlew', ['--console=plain', 'assembleRelease'], {
  cwd: 'android',
  stdio: 'inherit',
})
mkdirSync('release', { recursive: true })
const out = `release/xingjian-ledger-${version}.apk`
const dir = 'android/app/build/outputs/apk/release/'
const { elements } = JSON.parse(readFileSync(dir + 'output-metadata.json', 'utf8'))
cpSync(dir + elements[0].outputFile, out)
console.log(out)
