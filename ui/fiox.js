/**
 * @fileOverview
 *
 * 拓展 fio 的能力（纯前端本地版）
 *
 * @author: kityminder contributors
 */

KityMinder.registerUI('fiox', function(minder) {
    var eve = minder.getUI('eve');
    eve.setup(fio.user);

    /* 初始化本地存储（IndexedDB 虚拟文件系统），并广播登录完成事件 */
    Promise.resolve(fio.user.check()).then(function(user) {
        fio.user.fire('login', user);
    });
});
