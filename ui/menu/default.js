/**
 * @fileOverview
 *
 * 菜单默认选择项目
 *
 * @author: techird
 * @copyright: Baidu FEX, 2014
 */
KityMinder.registerUI('menu/default', function(minder) {

    minder.on('uiready', function() {

        var $menu = minder.getUI('menu/menu');
        var $open = minder.getUI('menu/open/open');
        var $recent = minder.getUI('menu/open/recent');
        var $save = minder.getUI('menu/save/save');
        var $draft = minder.getUI('menu/open/draft');
        var $netdisk = minder.getUI('menu/open/netdisk');

        setMenuDefaults();
        
        // $menu.show();
        // $menu.$tabs.select(1);
        // $open.$tabs.select(1);
        // return;

        loadLandingFile();
        function setMenuDefaults() {

            // 主菜单默认选中「打开」
            $menu.$tabs.select(1);

            // 打开菜单默认选中「本地文件」
            $open.$tabs.select(2);

            // 保存菜单默认选中「导出到本地」
            $save.$tabs.select(1);

            // 默认选中「我的文档」
            fio.user.check().then(function(user) {
                if (user) {
                    $save.$tabs.select(0);
                }
            });
        }

        function loadLandingFile() {

            /* 支持 index.html 管理页直接指定文件打开，如 edit.html?file=/apps/kityminder/xxx.km */
            var filePattern = /[?&]file=([^&#]+)/;
            var fileMatch = filePattern.exec(window.location.search);
            if (fileMatch) {
                return $netdisk.open(decodeURIComponent(fileMatch[1]));
            }

            var pattern = /(?:shareId|share_id)=(\w+)([&#]|$)/;
            var match = pattern.exec(window.location) || pattern.exec(document.referrer);

            if (match) {
                return;
            }

            // 检查最近文件 / 草稿箱
            fio.user.check().then(function(user) {
                var draft = $draft.last();
                var recent = $recent.last();

                // 登录
                if (user) {
                    if (recent) {
                        if (draft) {
                            if (recent.time > draft.time) openRecent();
                            else openDraft();
                        } else {
                            openRecent();
                        }
                    } else {
                        if (draft) openDraft();
                        else $open.$tabs.select(1); // locale netdisk
                    }
                } else {
                    if (draft) openDraft();
                    else $open.$tabs.select(2); // locale local
                }

                function openDraft() {
                    $open.$tabs.select(3);
                    $draft.openLast();
                }

                function openRecent() {
                    $open.$tabs.select(0);
                    $recent.loadLast();
                }
            });
        }
    });
});
