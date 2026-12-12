
// ==UserScript==
// @name         JavBus 独立启动器辅助脚本
// @namespace    javbus-launcher
// @version      0.1.0
// @description  在独立启动页面检测 JavBus 备用网址
// @match        https://ysiamzero-dot.github.io/javbus-launcher/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function () {
    'use strict';

    const status = document.getElementById('launcher-status');
    if (!status) return;

    status.textContent = '辅助脚本已启动，正在准备检测……';

    // 这里只放待验证的候选入口。
    // 后续会增加自动发现来源，不把候选入口直接当作官方地址。
    const candidates = [
        'https://www.javbus.com/',
        'https://javbus.com/'
    ];

    function checkUrl(url) {
        return new Promise(resolve => {
            const start = Date.now();

            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 12000,

                onload(response) {
                    const elapsed = Date.now() - start;
                    const content = response.responseText || '';

                    const looksLikeJavBus =
                        /javbus/i.test(response.finalUrl || url) &&
                        (/javbus/i.test(content) ||
                         /genre|movie|磁力|有码|无码/i.test(content));

                    resolve({
                        url,
                        elapsed,
                        code: response.status,
                        ok: response.status >= 200 &&
                            response.status < 400,
                        recognized: looksLikeJavBus
                    });
                },

                onerror() {
                    resolve({
                        url,
                        ok: false,
                        error: '连接失败'
                    });
                },

                ontimeout() {
                    resolve({
                        url,
                        ok: false,
                        error: '连接超时'
                    });
                }
            });
        });
    }

    async function start() {
        status.textContent = '正在检测候选入口……';

        const results = await Promise.all(
            candidates.map(checkUrl)
        );

        results.sort((a, b) => {
            if (a.ok !== b.ok) return Number(b.ok) - Number(a.ok);
            return (a.elapsed || Infinity) -
                   (b.elapsed || Infinity);
        });

        const box = document.createElement('div');
        box.style.marginTop = '18px';

        results.forEach(item => {
            const row = document.createElement('div');
            row.style.padding = '12px';
            row.style.marginTop = '10px';
            row.style.border = '1px solid #35445a';
            row.style.borderRadius = '8px';

            const title = document.createElement('div');
            title.textContent = item.url;
            title.style.overflowWrap = 'anywhere';

            const detail = document.createElement('div');
            detail.style.marginTop = '6px';
            detail.style.fontSize = '13px';

            if (!item.ok) {
                detail.textContent = '不可访问：' + (item.error || item.code);
                detail.style.color = '#ff9292';
            } else {
                detail.textContent =
                    (item.recognized ? '页面特征初步匹配' : '已连接，但未能确认页面特征') +
                    ' · ' + item.elapsed + ' ms';

                detail.style.color = item.recognized
                    ? '#8ee0a1'
                    : '#f0c674';

                const link = document.createElement('a');
                link.href = item.url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = '打开此入口';
                link.style.display = 'inline-block';
                link.style.marginTop = '8px';

                row.appendChild(title);
                row.appendChild(detail);
                row.appendChild(link);
                box.appendChild(row);
                return;
            }

            row.appendChild(title);
            row.appendChild(detail);
            box.appendChild(row);
        });

        status.textContent = '检测完成。';
        status.style.color = '#8ee0a1';
        status.after(box);
    }

    start();
})();
