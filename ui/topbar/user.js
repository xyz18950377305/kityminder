/**
 * @fileOverview
 *
 * 用户控制（纯前端本地版：无需登录）
 *
 * @author: kityminder contributors
 */

KityMinder.registerUI('topbar/user', function(minder) {

    var currentUser;

    var $userPanel = $('<div class="user-panel"></div>').appendTo('#panel');

    /* 用户按钮：点击打开文件管理页 */
    var $userButton = new FUI.Button({
        icon: {
            // 1px 透明图
            img: 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='
        },
        className: 'user-button'
    }).appendTo($userPanel[0]);

    /* 用户菜单 */
    var $userMenu = new FUI.PopupMenu({
        id: 'user-menu'
    }).appendTo(document.getElementById('content-wrapper')).positionTo($userButton);

    var menu = $userMenu.getMenuWidget().show();

    ['gotomanager'].forEach(function(name) {
        menu.appendItem(new FUI.Item({
            label: minder.getLang('ui.' + name),
            className: name,
            value: name
        }));
    });

    $userButton.on('click', function() {
        $userMenu.open();
        var $dom = $($userMenu.getElement());
        var $button = $($userButton.getElement());
        $dom.offset({
            left: $button.offset().left - $dom.outerWidth() + $button.outerWidth() - 10,
            top: $button.offset().top + $button.outerHeight()
        });
    });

    menu.on('select', function(e, info) {
        if (info.value == 'gotomanager') {
            window.location.href = window.location.href.substring(0, window.location.href.lastIndexOf('/') + 1) + 'index.html';
        }
        menu.clearSelect();
        $userMenu.hide();
    });

    minder.on('uiready', function() {
        fio.user.check().then(function(user) {
            $userButton.setLabel(user.username);
            $userButton.getIconWidget().setImage(user.smallImage);
            $userButton.show();
            currentUser = user;
        });
    });

    /**
     * 兼容旧接口：本地版无需登录，直接通过
     */
    function requireLogin() {}

    return {
        getCurrent: function() {
            return currentUser;
        },
        loginLink: function() {
            return $();
        },
        requireLogin: requireLogin
    };
});
