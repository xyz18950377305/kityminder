/**
 * @fileOverview
 *
 * SVG 兼容性补丁
 *
 * SVGGraphicsElement.getTransformToElement 已在现代浏览器（Chrome 89+ 等）中移除，
 * 而 kity 的坐标系计算依赖该 API，这里补回标准等价实现。
 */

(function() {

    function getTransformToElement(target) {
        return target.getScreenCTM().inverse().multiply(this.getScreenCTM());
    }

    if (window.SVGGraphicsElement && !window.SVGGraphicsElement.prototype.getTransformToElement) {
        window.SVGGraphicsElement.prototype.getTransformToElement = getTransformToElement;
    } else if (window.SVGElement && !window.SVGElement.prototype.getTransformToElement) {
        window.SVGElement.prototype.getTransformToElement = getTransformToElement;
    }

})();
