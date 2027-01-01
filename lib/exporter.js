/**
 * @fileOverview
 *
 * 纯前端导出器：把 km JSON 导出为 XMind(.xmind) / FreeMind(.mm)
 *
 * 替代原 native-support/export.php 后端：
 * - .xmind 是 zip 包，使用 lib/zip.js（STORE 模式，无需 worker）在浏览器内打包
 * - .mm 为纯文本 XML，直接拼装
 *
 * @author: kityminder contributors
 */

/* global zip: true */
(function(global) {

    /* 与原 PHP 版一致的进度标记映射 */
    var PROGRESS_NAMES = [
        'task-start', 'task-oct', 'task-quarter', 'task-3oct',
        'task-half', 'task-5oct', 'task-3quar', 'task-7oct', 'task-done'
    ];

    function uid() {
        var out = '';
        var hex = '0123456789abcdef';
        for (var i = 0; i < 32; i++) {
            out += hex.charAt(Math.floor(Math.random() * 16));
        }
        return out;
    }

    function escapeXml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function escapeAttr(text) {
        return escapeXml(text);
    }

    /* --------------------------------------------------------------
     * 遍历：转换 progress/resource 标记，收集内嵌图片
     * -------------------------------------------------------------- */

    function walkTree(node, images) {
        if (!node || !node.data) return node;

        var data = node.data;

        if (typeof data.progress == 'number' && PROGRESS_NAMES[data.progress - 1]) {
            data.progress = PROGRESS_NAMES[data.progress - 1];
        }

        if (Object.prototype.toString.call(data.resource) == '[object Array]') {
            data.resource = data.resource.join(',');
        }

        if (typeof data.image == 'string' && data.image.indexOf('data:') === 0) {
            var mimeMatch = /^data:([^;,]+)/.exec(data.image);
            var mime = (mimeMatch && mimeMatch[1]) || 'image/png';
            var suffix = mime.indexOf('jpeg') != -1 ? '.jpg' : (mime.indexOf('gif') != -1 ? '.gif' : '.png');
            var path = 'attachments/' + uid() + suffix;
            images.push({
                path: path,
                mime: mime,
                dataUrl: data.image
            });
            data.image = path;
        }

        (node.children || []).forEach(function(child) {
            walkTree(child, images);
        });

        return node;
    }

    /* --------------------------------------------------------------
     * XMind XML 生成（与原 PHP 模板输出保持一致）
     * -------------------------------------------------------------- */

    function xmindTopic(node, clazz) {
        var data = node.data || {};
        var id = uid();
        var timestamp = +new Date();
        var parts = [];

        parts.push('<topic id="' + id + '"' +
            (clazz ? ' structure-class="org.xmind.ui.map.clockwise"' : '') +
            ' timestamp="' + timestamp + '">');

        if (data.text != null) {
            parts.push('<title>' + escapeXml(data.text) + '</title>');
        }

        if (data.priority != null || data.progress != null) {
            parts.push('<marker-refs>');
            if (data.priority != null) {
                parts.push('<marker-ref marker-id="priority-' + escapeAttr(data.priority) + '"/>');
            }
            if (data.progress != null) {
                parts.push('<marker-ref marker-id="' + escapeAttr(data.progress) + '"/>');
            }
            parts.push('</marker-refs>');
        }

        if (data.image) {
            var size = data.imageSize || {};
            parts.push('<xhtml:img svg:height="' + escapeAttr(size.height || 0) +
                '" svg:width="' + escapeAttr(size.width || 0) +
                '" xhtml:src="xap:' + escapeAttr(data.image) + '"/>');
        }

        if (node.children && node.children.length) {
            parts.push('<children>');
            parts.push('<topics type="attached">');
            node.children.forEach(function(child) {
                parts.push(xmindTopic(child, false));
            });
            parts.push('</topics>');
            parts.push('</children>');
        }

        if (data.resource) {
            parts.push('<labels>');
            parts.push('<label>' + escapeXml(data.resource) + '</label>');
            parts.push('</labels>');
        }

        parts.push('</topic>');

        return parts.join('');
    }

    function xmindContent(json, meta, revision) {
        var xmlns = revision
            ? 'xmlns="urn:xmind:xmap:xmlns:revision:1.0"'
            : 'xmlns="urn:xmind:xmap:xmlns:content:2.0"';

        return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>' +
            '<xmap-' + (revision ? 'revision-content' : 'content') + ' ' + xmlns +
            ' xmlns:fo="http://www.w3.org/1999/XSL/Format"' +
            ' xmlns:svg="http://www.w3.org/2000/svg"' +
            ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' +
            ' xmlns:xlink="http://www.w3.org/1999/xlink"' +
            ' timestamp="1407310121003" version="2.0">' +
            '<sheet id="' + meta.id + '" timestamp="' + meta.timestamp + '"' +
            (revision ? ' xmlns="urn:xmind:xmap:xmlns:content:2.0"' : '') + '>' +
            (json.data ? xmindTopic(json, true) : '') +
            '<title>画布 1</title>' +
            '</sheet>' +
            '</xmap-' + (revision ? 'revision-content' : 'content') + '>';
    }

    function xmindMeta() {
        return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>' +
            '<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0" version="2.0">' +
            '<Creator><Name>XMind</Name><Version>3.4.1.201401221918</Version></Creator>' +
            '<Thumbnail><Origin><X>209</X><Y>113</Y></Origin>' +
            '<BackgroundColor>#F3F4F9</BackgroundColor></Thumbnail>' +
            '</meta>';
    }

    function xmindRevisions(meta, revisions) {
        return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>' +
            '<xmap-revisions media-type="application/vnd.xmind.sheet" next-rev-num="2" resource-id="' + meta.id + '">' +
            '<revision creator-name="XMind" creator-version="3.4.1.201401221918"' +
            ' resource="Revisions/' + meta.id + '/rev-1-' + revisions.timestamp + '.xml" rev-num="1"' +
            ' timestamp="' + revisions.timestamp + '"/>' +
            '</xmap-revisions>';
    }

    function xmindManifest(meta, revisions, attachments) {
        var parts = [];
        parts.push('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
        parts.push('<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">');
        if (attachments.length) {
            parts.push('<file-entry full-path="attachments/" media-type=""/>');
            attachments.forEach(function(attach) {
                parts.push('<file-entry full-path="' + escapeAttr(attach.path) + '" media-type="' + escapeAttr(attach.mime) + '"/>');
            });
        }
        parts.push('<file-entry full-path="content.xml" media-type="text/xml"/>');
        parts.push('<file-entry full-path="META-INF/" media-type=""/>');
        parts.push('<file-entry full-path="META-INF/manifest.xml" media-type="text/xml"/>');
        parts.push('<file-entry full-path="meta.xml" media-type="text/xml"/>');
        parts.push('<file-entry full-path="Revisions/" media-type=""/>');
        parts.push('<file-entry full-path="Revisions/' + meta.id + '/" media-type=""/>');
        parts.push('<file-entry full-path="Revisions/' + meta.id + '/rev-1-' + revisions.timestamp + '.xml" media-type=""/>');
        parts.push('<file-entry full-path="Revisions/' + meta.id + '/revisions.xml" media-type=""/>');
        parts.push('<file-entry full-path="Thumbnails/" media-type=""/>');
        parts.push('<file-entry full-path="Thumbnails/thumbnail.png" media-type="image/png"/>');
        parts.push('</manifest>');
        return parts.join('');
    }

    function toXMind(json) {
        var meta = {
            id: uid(),
            timestamp: +new Date()
        };
        var revisions = {
            timestamp: +new Date()
        };
        var attachments = [];

        walkTree(json, attachments);

        var entries = [
            {
                name: 'content.xml',
                content: xmindContent(json, meta, false)
            },
            {
                name: 'meta.xml',
                content: xmindMeta()
            },
            {
                name: 'META-INF/manifest.xml',
                content: xmindManifest(meta, revisions, attachments)
            },
            {
                name: 'Revisions/' + meta.id + '/revisions.xml',
                content: xmindRevisions(meta, revisions)
            },
            {
                name: 'Revisions/' + meta.id + '/rev-1-' + revisions.timestamp + '.xml',
                content: xmindContent(json, meta, true)
            }
        ];

        attachments.forEach(function(attach) {
            entries.push({
                name: attach.path,
                dataUrl: attach.dataUrl
            });
        });

        return new Promise(function(resolve, reject) {
            if (typeof zip == 'undefined') {
                reject(new Error('zip.js 未加载'));
                return;
            }

            zip.createWriter(new zip.BlobWriter('application/octet-stream'), function(zipWriter) {
                var index = 0;

                function next() {
                    if (index >= entries.length) {
                        zipWriter.close(function(blob) {
                            resolve(blob);
                        });
                        return;
                    }
                    var entry = entries[index++];
                    var reader = entry.dataUrl
                        ? new zip.Data64URIReader(entry.dataUrl)
                        : new zip.TextReader(entry.content);
                    zipWriter.add(entry.name, reader, next, null, {
                        level: 0
                    });
                }

                next();

            }, reject, true /* STORE 模式打包，无需 deflate worker */);
        });
    }

    /* --------------------------------------------------------------
     * FreeMind 生成
     * -------------------------------------------------------------- */

    function freemindNode(node, position) {
        var data = node.data || {};
        var id = uid();
        var timestamp = +new Date();
        var parts = [];

        parts.push('<node CREATED="' + timestamp + '" ID="ID_' + id + '" MODIFIED="' + timestamp + '"' +
            (data.text != null ? ' TEXT="' + escapeAttr(data.text) + '"' : '') +
            (position ? ' POSITION="' + position + '"' : '') + '>');

        if (node.children && node.children.length) {
            node.children.forEach(function(child, index) {
                var childPosition;
                if (position == null) {
                    // 根节点下的子节点：奇偶交替左右分布
                    childPosition = index % 2 === 0 ? 'right' : 'left';
                } else {
                    childPosition = position;
                }
                parts.push(freemindNode(child, childPosition));
            });
        }

        if (data.priority != null) {
            parts.push('<icon BUILTIN="full-' + escapeAttr(data.priority) + '"/>');
        }

        if (data.image) {
            var size = data.imageSize || {};
            parts.push('<richcontent TYPE="NODE"><html><head></head><body>' +
                '<img src="' + escapeAttr(data.image) + '" width="' + escapeAttr(size.width || 0) +
                '" height="' + escapeAttr(size.height || 0) + '"/>' +
                '</body></html></richcontent>');
        }

        parts.push('</node>');

        return parts.join('');
    }

    function toFreeMind(json) {
        return '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<map version="1.0.1">\n' +
            '<!-- To view this file, download free mind mapping software FreeMind from http://freemind.sourceforge.net -->\n' +
            freemindNode(json, null) + '\n' +
            '</map>';
    }

    /* export */
    global.KMExporter = {
        toXMind: toXMind,
        toFreeMind: toFreeMind
    };

})(window);
