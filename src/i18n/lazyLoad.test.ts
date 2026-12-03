import { describe, expect, it } from 'vitest'
import i18n, { i18nReady } from '.'
import ko from './locales/ko.json'
import de from './locales/de.json'
import { cachedPolicy, loadPolicy } from '../pages/privacy/policy'
import { POLICIES } from '../pages/privacy/policies'

describe('語言包與政策全文按需載入', () => {
  it('一開始只有繁體中文；切換語言時才下載那一種語言，切換後立刻生效', async () => {
    await i18nReady
    await i18n.changeLanguage('zh-TW')
    expect(i18n.hasResourceBundle('zh-TW', 'translation')).toBe(true)
    expect(i18n.hasResourceBundle('ko', 'translation')).toBe(false)
    expect(i18n.hasResourceBundle('de', 'translation')).toBe(false)

    await i18n.changeLanguage('ko')
    expect(i18n.hasResourceBundle('ko', 'translation')).toBe(true)
    expect(i18n.t('nav.today')).toBe(ko.nav.today)
    // 沒用到的語言仍然沒下載
    expect(i18n.hasResourceBundle('de', 'translation')).toBe(false)

    await i18n.changeLanguage('de')
    expect(i18n.t('nav.today')).toBe(de.nav.today)
    await i18n.changeLanguage('zh-TW')
    expect(i18n.t('nav.today')).toBe('今天')
  })

  it('隱私權政策只載入目前語言那一份，載入過就同步取得；未知語言顯示繁體中文', async () => {
    expect(cachedPolicy('ja')).toBeUndefined()
    expect(cachedPolicy('ko')).toBeUndefined()
    expect(await loadPolicy('ko')).toEqual(POLICIES.ko)
    expect(cachedPolicy('ko')).toBe(cachedPolicy('ko'))
    // 日文還沒用到，不會順便載入
    expect(cachedPolicy('ja')).toBeUndefined()
    expect(await loadPolicy('es')).toEqual(POLICIES['zh-TW'])
    expect(await loadPolicy(undefined)).toBe(cachedPolicy('zh-TW'))
  })
})
