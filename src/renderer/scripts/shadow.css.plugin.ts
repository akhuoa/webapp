import * as postcss from 'postcss';
import type { Plugin } from 'vite';
import type { CompilerOptions } from 'vue/compiler-sfc';

import { toShadowSelector, toShadowValue } from '../src/common/shadowCss.ts';

// Make the given CSS suitable for our shadow root (see src/common/shadowCss.ts), processing its selectors and its
// declaration values separately.
// Note: Tailwind CSS registers its custom properties (e.g., --tw-shadow) using @property rules, so that they have an
//       initial value, but @property rules don't apply within a shadow root. For browsers that don't support @property
//       rules, Tailwind CSS also sets those initial values in a `properties` layer, within an @supports rule that only
//       matches those browsers. So, we unwrap that @supports rule, so that those initial values are always set (or
//       utilities such as `shadow-*` wouldn't work).

export const toShadowCssAst = (css: string): string => {
  const root = postcss.parse(css);

  root.walkAtRules('layer', (layer) => {
    if (layer.params.trim() === 'properties') {
      layer.each((node) => {
        if (node.type === 'atrule' && node.name === 'supports' && node.nodes) {
          node.replaceWith(...node.nodes);
        }
      });
    }
  });

  root.walkRules((rule) => {
    rule.selector = toShadowSelector(rule.selector);
  });

  root.walkDecls((decl) => {
    decl.value = toShadowValue(decl.value);
  });

  // Note: the conditions of a container query are also converted (e.g., `@container (width < 26rem)`) since a `rem` in
  //       them is also relative to the font size of the host document's root element, while the sizes of what is in
  //       the container no longer are. The conditions of a media query are left alone since a `rem` in them is
  //       relative to the browser's default font size, whatever the font size of the host document's root element.

  root.walkAtRules('container', (atRule) => {
    atRule.params = toShadowValue(atRule.params);
  });

  return root.toString();
};

// A Vite plugin to make the CSS of our OpenCOR component suitable for its shadow root (see toShadowCssAst()).
// Note #1: this plugin must not be enforced as 'pre' or 'post'. Indeed, it must run after Vite has processed our CSS
//          (i.e. after Tailwind CSS has generated our utilities and after @import rules have been inlined), but before
//          Vite turns our CSS into a JavaScript module (e.g., a string for `?inline` CSS and the styles of our custom
//          element's components).
// Note #2: we only process the CSS of our OpenCOR component and that of CellDL Editor (see src/celldl/runtime.ts), i.e.
//          not the CSS of our demo host applications (e.g., src/App.vue), which doesn't end up in our shadow root.

const OPENCOR_CSS_REGEX =
  /[\\/]src[\\/]renderer[\\/]src[\\/](?:assets|components)[\\/]|[\\/]@celldl[\\/]editor[\\/]dist[\\/]/;
const CSS_REGEX = /\.css(?:$|\?)|[?&]lang\.css(?:$|&)/;

// The components that are to be compiled as custom element components, i.e. those of our OpenCOR component (but not
// those of our demo host applications, e.g., src/App.vue), so that Vue injects their styles into our shadow root rather
// than into the host document's head (see the customElement option of Vue's Vite plugin).

export const OPENCOR_CUSTOM_ELEMENT_COMPONENTS = /[\\/]src[\\/]renderer[\\/]src[\\/]components[\\/].+\.vue$/;

export const shadowCssPlugin = (): Plugin => {
  return {
    name: 'opencor-shadow-css',
    transform(code, id) {
      if (!OPENCOR_CSS_REGEX.test(id) || !CSS_REGEX.test(id)) {
        return null;
      }

      return {
        code: toShadowCssAst(code),
        map: null
      };
    }
  };
};

// A Vue template compiler transform to make the static style attributes of our OpenCOR component's templates suitable
// for its shadow root (see toShadowValue()), e.g., `style="width: 39rem;"` becomes `style="width: 624px;"`.
// Note #1: Vue's own transforms run before ours and one of them replaces a static style attribute with a `:style`
//          directive, the expression of which is the JSON version of the style (see transformStyle() in
//          @vue/compiler-dom). So, this is what we look for and process. Such a directive is told apart from a `:style`
//          directive of ours by its source, which is that of the static style attribute. (We still handle a static
//          style attribute, should Vue no longer replace it.)
// Note #2: dynamic styles (e.g., `:style="..."`) are not processed, so their `rem` units must be converted at run time
//          (see toShadowValue() in src/common/shadowCss.ts and, for instance, BaseDialog.vue).

type NodeTransform = NonNullable<CompilerOptions['nodeTransforms']>[number];

const ELEMENT_NODE = 1;
const ATTRIBUTE_NODE = 6;
const DIRECTIVE_NODE = 7;

const toShadowStyleObject = (json: string): string | null => {
  try {
    const style = JSON.parse(json) as unknown;

    if (!style || typeof style !== 'object' || Array.isArray(style)) {
      return null;
    }

    return JSON.stringify(
      Object.fromEntries(
        Object.entries(style).map(([name, value]) => [name, typeof value === 'string' ? toShadowValue(value) : value])
      )
    );
  } catch {
    return null;
  }
};

export const shadowStyleNodeTransform: NodeTransform = (node, context) => {
  if (node.type !== ELEMENT_NODE || !OPENCOR_CUSTOM_ELEMENT_COMPONENTS.test(context.filename)) {
    return;
  }

  for (const prop of node.props) {
    if (prop.type === ATTRIBUTE_NODE && prop.name === 'style' && prop.value) {
      prop.value.content = toShadowValue(prop.value.content);
    } else if (
      prop.type === DIRECTIVE_NODE &&
      prop.name === 'bind' &&
      prop.arg &&
      'content' in prop.arg &&
      prop.arg.content === 'style' &&
      prop.exp &&
      'content' in prop.exp &&
      /^style\s*=/.test(prop.loc.source)
    ) {
      const style = toShadowStyleObject(prop.exp.content);

      if (style !== null) {
        prop.exp.content = style;
      }
    }
  }
};
