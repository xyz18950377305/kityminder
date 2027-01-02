/**
 * @fileOverview
 *
 * 为 FIO 提供纯前端的本地存储支持
 *
 * - 用户系统：本地单用户，无需登录（替代百度网盘 OAuth）
 * - 文件系统：IndexedDB 虚拟文件系统（替代百度网盘 PCS 接口）
 *
 * 目录结构与原网盘版保持一致（/apps/kityminder/...），
 * 因此原有的文件浏览器（netdiskfinder）等 UI 无需改动即可工作。
 *
 * @author: kityminder contributors
 */

/* global fio: true */
(function(window, Promise) {

    var DB_NAME = 'kityminder-local-fs';
    var STORE = 'kv';
    var FS_KEY = 'fs';
    var BASE = '/apps/kityminder';

    /* ------------------------------------------------------------------
     * 虚拟文件系统：整个文件树保存在 IndexedDB 的一条记录里，
     * 内存中持有副本，所有操作在内存完成后统一写回。
     * ------------------------------------------------------------------ */

    var state = null; // { nodes: { path: {isDir, ctime, mtime, size, content} } }
    var readyPromise = null;

    function openDB() {
        return new Promise(function(resolve, reject) {
            var req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = function() {
                var db = req.result;
                if (!db.objectStoreNames.contains(STORE)) {
                    db.createObjectStore(STORE);
                }
            };
            req.onsuccess = function() {
                resolve(req.result);
            };
            req.onerror = function() {
                reject(req.error);
            };
        });
    }

    function kv(mode, fn) {
        return openDB().then(function(db) {
            return new Promise(function(resolve, reject) {
                var tx = db.transaction(STORE, mode);
                var store = tx.objectStore(STORE);
                Promise.resolve(fn(store)).then(resolve, reject);
                tx.onabort = function() {
                    reject(tx.error || new Error('transaction aborted'));
                };
                tx.onerror = function() {
                    reject(tx.error);
                };
            });
        });
    }

    function idbRequest(request) {
        return new Promise(function(resolve, reject) {
            request.onsuccess = function() {
                resolve(request.result);
            };
            request.onerror = function() {
                reject(request.error);
            };
        });
    }

    function normalize(path) {
        path = String(path || '/').replace(/\\/g, '/');
        var parts = path.split('/');
        var stack = [];
        for (var i = 0; i < parts.length; i++) {
            var part = parts[i];
            if (!part || part == '.') continue;
            if (part == '..') {
                stack.pop();
            } else {
                stack.push(part);
            }
        }
        return '/' + stack.join('/');
    }

    function parentOf(path) {
        path = normalize(path);
        var index = path.lastIndexOf('/');
        if (index <= 0) return '/';
        return path.substr(0, index);
    }

    function baseName(path) {
        path = normalize(path);
        if (path == '/') return '';
        return path.substr(path.lastIndexOf('/') + 1);
    }

    function joinPath(dir, name) {
        return normalize(dir + '/' + name);
    }

    function isUnder(child, ancestor) {
        child = normalize(child);
        ancestor = normalize(ancestor);
        if (ancestor == '/') return true;
        return child.indexOf(ancestor + '/') === 0;
    }

    function now() {
        return new Date();
    }

    function ensureState() {
        if (readyPromise) return readyPromise;
        readyPromise = kv('readonly', function(store) {
            return idbRequest(store.get(FS_KEY));
        }).then(function(record) {
            state = record || {
                nodes: {}
            };
            if (!state.nodes[BASE]) {
                state.nodes[BASE] = {
                    isDir: true,
                    ctime: now(),
                    mtime: now()
                };
                return persist();
            }
        });
        return readyPromise;
    }

    function persist() {
        return kv('readwrite', function(store) {
            return idbRequest(store.put(state, FS_KEY));
        });
    }

    /* ------------------------------------------------------------------
     * 错误对象：兼容 PCS 风格的 error_code
     * ------------------------------------------------------------------ */

    function fileError(code, message) {
        var detail = {
            error_code: code,
            error_msg: message
        };
        var e = new fio.FileRequestError(detail);
        e.detail = detail;
        e.message = message;
        return e;
    }

    /* ------------------------------------------------------------------
     * 各文件操作的实现
     * ------------------------------------------------------------------ */

    function makeFile(path, node, data) {
        path = normalize(path);
        var file = new fio.file.File(path);
        file.isDir = !!node.isDir;
        file.createTime = new Date(node.ctime);
        file.modifyTime = new Date(node.mtime);
        file.size = node.size || 0;
        file.provider = 'local';
        file.origin = node.origin || null;
        if (data !== undefined) file.data = data;
        return file;
    }

    function ensureParents(path) {
        var parent = parentOf(path);
        if (parent == '/' || state.nodes[parent]) return;
        ensureParents(parent);
        state.nodes[parent] = {
            isDir: true,
            ctime: now(),
            mtime: now()
        };
    }

    function contentSize(content) {
        if (content == null) return 0;
        if (typeof content == 'string') return content.length;
        if (content.size != null) return content.size;
        return 0;
    }

    function opRead(request) {
        var path = normalize(request.path);
        var node = state.nodes[path];
        if (!node) throw fileError(31064, '文件不存在: ' + path);
        if (node.isDir) throw fileError(31065, '目标是目录: ' + path);

        var content = node.content;
        if (request.dataType == fio.file.TYPE_JSON && typeof content == 'string') {
            try {
                content = JSON.parse(content);
            } catch (e) {
                throw fileError(31066, '文件内容不是合法的 JSON: ' + path);
            }
        }

        return makeFile(path, node, new fio.file.Data(content));
    }

    function opWrite(request) {
        var path = normalize(request.path);
        var content = request.data.content;
        var node = state.nodes[path];

        if (node && node.isDir) throw fileError(31061, '同名目录已存在: ' + path);

        if (node && request.dupPolicy == fio.file.DUP_FAIL) {
            throw fileError(31061, '文件已存在: ' + path);
        }

        if (node && request.dupPolicy == fio.file.DUP_RENAME) {
            path = freePath(path);
        }

        ensureParents(path);

        state.nodes[path] = {
            isDir: false,
            ctime: node ? node.ctime : now(),
            mtime: now(),
            size: contentSize(content),
            content: content
        };

        return persist().then(function() {
            return makeFile(path, state.nodes[path], request.data);
        });
    }

    function opList(request) {
        var dir = normalize(request.path);
        var files = [];
        Object.keys(state.nodes).forEach(function(path) {
            if (path == dir) return;
            if (parentOf(path) != dir) return;
            files.push(makeFile(path, state.nodes[path]));
        });
        return Promise.resolve(files);
    }

    function opMkdir(request) {
        var path = normalize(request.path);
        if (path == '/') throw fileError(31061, '无效的目录名');
        var node = state.nodes[path];

        if (node) throw fileError(31061, '已存在同名目录: ' + path);

        ensureParents(path);
        state.nodes[path] = {
            isDir: true,
            ctime: now(),
            mtime: now()
        };

        return persist().then(function() {
            return makeFile(path, state.nodes[path]);
        });
    }

    function opMove(request) {
        var from = normalize(request.path);
        var to = normalize(request.newPath);

        var node = state.nodes[from];
        if (!node) throw fileError(31064, '文件不存在: ' + from);
        if (isUnder(to, from)) throw fileError(31067, '不能把目录移动到它自己内部');

        var target = state.nodes[to];
        if (target) {
            if (request.dupPolicy == fio.file.DUP_FAIL) {
                throw fileError(31061, '目标已存在: ' + to);
            }
            if (request.dupPolicy == fio.file.DUP_RENAME) {
                to = freePath(to);
            } else {
                // overwrite：目标若是目录，先清掉
                if (target.isDir) removeDeep(to);
            }
        }

        ensureParents(to);

        // 移动目录时连带所有子节点
        var moves = {};
        moves[from] = to;
        if (node.isDir) {
            Object.keys(state.nodes).forEach(function(path) {
                if (isUnder(path, from)) {
                    moves[path] = to + path.substr(from.length);
                }
            });
        }

        Object.keys(moves).forEach(function(oldPath) {
            var newPath = moves[oldPath];
            var moved = state.nodes[oldPath];
            moved.mtime = now();
            delete state.nodes[oldPath];
            state.nodes[newPath] = moved;
        });

        /* 移入回收站时记录来源路径，供「恢复」使用 */
        if (isUnder(to, BASE + '/.recycle') && state.nodes[to]) {
            state.nodes[to].origin = from;
        }

        return persist().then(function() {
            return makeFile(to, state.nodes[to]);
        });
    }

    function opDelete(request) {
        var path = normalize(request.path);
        if (path == BASE) throw fileError(31068, '不能删除根目录');
        var node = state.nodes[path];
        if (!node) throw fileError(31064, '文件不存在: ' + path);

        removeDeep(path);
        return persist().then(function() {
            return new fio.file.File(path);
        });
    }

    function removeDeep(path) {
        Object.keys(state.nodes).forEach(function(key) {
            if (key == path || isUnder(key, path)) {
                delete state.nodes[key];
            }
        });
    }

    function freePath(path) {
        if (!state.nodes[path]) return path;
        var dir = parentOf(path);
        var name = baseName(path);
        var dot = name.lastIndexOf('.');
        var stem, ext;
        if (dot > 0) {
            stem = name.substr(0, dot);
            ext = name.substr(dot);
        } else {
            stem = name;
            ext = '';
        }
        for (var i = 1; ; i++) {
            var candidate = joinPath(dir, stem + ' (' + i + ')' + ext);
            if (!state.nodes[candidate]) return candidate;
        }
    }

    /* ------------------------------------------------------------------
     * Provider 注册
     * ------------------------------------------------------------------ */

    function handle(request) {
        return ensureState().then(function() {
            switch (request.method) {
                case fio.file.METHOD_READ:
                    return opRead(request);
                case fio.file.METHOD_WRITE:
                    return opWrite(request);
                case fio.file.METHOD_LIST:
                    return opList(request);
                case fio.file.METHOD_MKDIR:
                    return opMkdir(request);
                case fio.file.METHOD_MOVE:
                    return opMove(request);
                case fio.file.METHOD_DELETE:
                    return opDelete(request);
                default:
                    throw new Error('Not Supported File Request: ' + request.method);
            }
        });
    }

    fio.provider.register('local', {
        handle: handle,
        init: function() {
            return ensureState();
        }
    });

    fio.provider.init('local');

    /* ------------------------------------------------------------------
     * 本地用户系统：无需登录，始终在线
     * ------------------------------------------------------------------ */

    var localUser = null;

    function getUser() {
        if (!localUser) {
            localUser = new fio.user.User('local', '本地用户');
            // 1px 透明图占位头像
            localUser.smallImage = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';
            localUser.largeImage = localUser.smallImage;
        }
        return localUser;
    }

    function check() {
        return Promise.resolve(getUser());
    }

    fio.user.impl({
        init: function() {},
        check: check,
        login: check,
        logout: check,
        current: getUser
    });

    /* 供管理页使用的基础路径 */
    fio.local = {
        BASE: BASE,
        normalize: normalize,
        parentOf: parentOf,
        baseName: baseName,
        joinPath: joinPath
    };

})(window, Promise);
