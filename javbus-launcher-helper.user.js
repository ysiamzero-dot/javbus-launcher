
// ==UserScript==
// @name         JavBus 独立启动器辅助脚本
// @namespace    https://github.com/ysiamzero-dot/javbus-launcher
// @version      0.2.0
// @description  自动发现并检测 JavBus 候选备用网址
// @match        https://ysiamzero-dot.github.io/javbus-launcher/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function () {
    'use strict';

    const status = document.getElementById('launcher-status');
    const resultsBox = document.getElementById('results');
    const scanButton = document.getElementById('scan-button');
    const openBestButton = document.getElementById('open-best');

    if (!status || !resultsBox || !scanButton || !openBestButton) {
        return;
    }

    // 自动发现来源
    const SOURCES = [
        {
            name: 'GitHub 公开站点清单',
            url: 'https://raw.githubusercontent.com/peach-mitao/peach-userscript/main/jav-sites.json',

            parse(text) {
                const data = JSON.parse(text);
                const site = (data.sites || []).find(
                    item => item.id === 'javbus'
                );

                return site && Array.isArray(site.domains)
                    ? site.domains
                    : [];
            }
        }
    ];

    // 保留基础候选地址，避免外部来源失效时完全没有结果
    const BASE_CANDIDATES = [
        'javbus.com',
        'www.javbus.com'
    ];

    const MAX_CANDIDATES = 30;

    let bestUrl = null;

    // 通用请求
    function request(url, timeout = 12000) {
        return new Promise(resolve => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout,

                headers: {
                    'Cache-Control': 'no-cache'
                },

                onload(response) {
                    resolve({
                        ok: response.status >= 200 &&
                            response.status < 400,

                        status: response.status,
                        text: response.responseText || '',
                        finalUrl: response.finalUrl || url
                    });
                },

                onerror() {
                    resolve({
                        ok: false,
                        error: '连接失败'
                    });
                },

                ontimeout() {
                    resolve({
                        ok: false,
                        error: '连接超时'
                    });
                }
            });
        });
    }

    // 清理和验证域名
    function cleanDomain(value) {
        try {
            let raw = String(value || '')
                .trim()
                .toLowerCase();

            if (!raw) return null;

            if (!/^https?:\/\//i.test(raw)) {
                raw = 'https://' + raw;
            }

            const parsed = new URL(raw);

            const host = parsed.hostname.replace(/^www\./, '');

            const validDomain =
                /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

            if (!validDomain.test(host)) {
                return null;
            }

            // 只接受与 JavBus 相关的候选域名
            if (!/(javbus|javsee|dmmsee|busfan|busdmm)/i.test(host)) {
                return null;
            }

            return host;

        } catch (_) {
            return null;
        }
    }

    // 自动发现候选域名
    async function discover() {
        const found = new Set(BASE_CANDIDATES);

        const sourceNotes = [];

        const sourceResults = await Promise.all(
            SOURCES.map(async source => {

                const response = await request(
                    source.url,
                    10000
                );

                if (!response.ok) {
                    return {
                        name: source.name,
                        error: response.error ||
                            ('HTTP ' + response.status)
                    };
                }

                try {
                    const domains = source.parse(response.text);

                    domains.forEach(value => {
                        const domain = cleanDomain(value);

                        if (domain) {
                            found.add(domain);
                        }
                    });

                    return {
                        name: source.name,
                        count: domains.length
                    };

                } catch (_) {
                    return {
                        name: source.name,
                        error: '清单解析失败'
                    };
                }
            })
        );

        sourceResults.forEach(item => {
            sourceNotes.push(
                item.error
                    ? item.name + '：' + item.error
                    : item.name + '：发现 ' + item.count + ' 项'
            );
        });

        return {
            domains: Array.from(found).slice(0, MAX_CANDIDATES),
            sourceNotes
        };
    }

    // 判断页面是否具有 JavBus 特征
    function looksLikeJavBus(html, finalUrl) {
        const sample = String(html || '').slice(0, 500000);

        const hasBrand =
            /JavBus/i.test(sample) ||
            /javbus/i.test(finalUrl);

        const hasStructure =
            /(genre|movie|magnet|磁力|有码|无码|女優|演员|番号)/i.test(sample);

        const looksBlocked =
            /(verify you are human|checking your browser|captcha|请完成安全验证)/i.test(sample);

        return hasBrand &&
            hasStructure &&
            !looksBlocked;
    }

    // 检测单个地址
    async function checkDomain(domain) {
        const url = 'https://' + domain + '/';

        const started = Date.now();

        const response = await request(url, 12000);

        const elapsed = Date.now() - started;

        const recognized =
            response.ok &&
            looksLikeJavBus(
                response.text,
                response.finalUrl
            );

        return {
            domain,
            url: response.finalUrl || url,
            elapsed,
            status: response.status,
            reachable: response.ok,
            recognized,
            error: response.error ||
                (!response.ok ? 'HTTP ' + response.status : '')
        };
    }

    // 显示检测结果
    function render(items, sourceNotes) {
        resultsBox.replaceChildren();

        const note = document.createElement('p');

        note.className = 'meta';

        note.textContent =
            '候选来源：' + sourceNotes.join('；');

        resultsBox.appendChild(note);

        items.forEach(item => {
            const card = document.createElement('div');

            card.className = 'result';

            const top = document.createElement('div');

            top.className = 'result-top';

            const domain = document.createElement('div');

            domain.className = 'domain';

            domain.textContent = item.domain;

            const state = document.createElement('div');

            state.className = item.recognized
                ? 'good'
                : item.reachable
                    ? 'warn'
                    : 'bad';

            state.textContent = item.recognized
                ? '页面特征匹配'
                : item.reachable
                    ? '可连接，未确认身份'
                    : '不可访问';

            top.append(domain, state);

            const meta = document.createElement('div');

            meta.className = 'meta';

            meta.textContent = item.reachable
                ? 'HTTP ' + item.status +
                    ' · ' + item.elapsed + ' ms'
                : (item.error || '连接失败');

            card.append(top, meta);

            if (item.recognized) {
                const link = document.createElement('a');

                link.href = item.url;

                link.target = '_blank';

                link.rel = 'noopener noreferrer';

                link.textContent = '打开此入口';

                card.appendChild(link);
            }

            resultsBox.appendChild(card);
        });
    }

    // 开始检测
    async function start() {
        scanButton.disabled = true;

        openBestButton.disabled = true;

        bestUrl = null;

        resultsBox.replaceChildren();

        status.textContent =
            '正在从公开来源获取候选域名……';

        const discovery = await discover();

        status.textContent =
            '已发现 ' + discovery.domains.length +
            ' 个候选域名，正在逐个检测……';

        const results = await Promise.all(
            discovery.domains.map(checkDomain)
        );

        results.sort((a, b) => {
            if (a.recognized !== b.recognized) {
                return Number(b.recognized) -
                    Number(a.recognized);
            }

            if (a.reachable !== b.reachable) {
                return Number(b.reachable) -
                    Number(a.reachable);
            }

            return a.elapsed - b.elapsed;
        });

        const verified = results.filter(
            item => item.recognized
        );

        if (verified.length > 0) {
            bestUrl = verified[0].url;

            status.textContent =
                '检测完成：找到 ' + verified.length +
                ' 个页面特征匹配的入口，最快入口约 ' +
                verified[0].elapsed + ' ms。';

            status.style.color = '#8ee0a1';

            openBestButton.disabled = false;

        } else {
            status.textContent =
                '检测完成，但没有候选入口通过页面特征检查。' +
                '可能是当前网络无法访问，或站点启用了验证。';

            status.style.color = '#f0c674';
        }

        render(results, discovery.sourceNotes);

        scanButton.disabled = false;
    }

    // 绑定按钮
    scanButton.addEventListener('click', start);

    openBestButton.addEventListener('click', () => {
        if (bestUrl) {
            window.open(bestUrl, '_blank', 'noopener');
        }
    });

    // 自动启动
    scanButton.disabled = false;

    status.textContent =
        '辅助脚本已启动，准备自动发现备用网址……';

    start();

})();
