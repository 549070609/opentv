import selectorParser from 'postcss-selector-parser';

const scope = '[data-od-product="opentv"]';

function scopeSelectors(rule) {
  const selectors = selectorParser().astSync(rule.selector);
  const scoped = new Set();
  for (const selector of selectors.nodes) {
    const first = selector.first;
    if (first.type === 'combinator' || first.type === 'nesting') {
      throw rule.error('Flatten nested selectors before scoping mounted CSS');
    }
    if ([':root', ':host', 'html', 'body', '#root'].includes(first.toString().trim())) {
      first.remove();
      const relation = selector.nodes.find(node => node.type === 'combinator');
      if (relation && ![' ', '>'].includes(relation.value)) {
        throw rule.error('A mounted root cannot target its siblings');
      }
      scoped.add(scope + selector.toString());
    } else {
      scoped.add(scope + ' ' + selector.toString().trim());
    }
  }
  rule.selector = [...scoped].join(', ');
}

// Only the product package discovers this config. Vite processes lazy
// chunks and dependency styles (including React Flow) through it too.
const mountedCss = {
  postcssPlugin: 'opentv-mounted-css',
  Once(root) {
    root.walkAtRules(at => {
      switch (at.name.toLowerCase()) {
        case 'font-face':
        case 'keyframes':
        case '-webkit-keyframes':
        case 'property':
          at.remove();
          break;
        case 'layer':
          // Retain base's lower priority without registering a global layer name.
          if (!at.nodes) throw at.error('Layer ordering belongs to the shell');
          at.params = '';
          break;
        case 'media':
        case 'container':
        case 'supports':
          break;
        default:
          throw at.error('Unsupported at-rule in mounted CSS');
      }
    });
    root.walkRules(rule => {
      for (let parent = rule.parent; parent; parent = parent.parent) {
        if (parent.type === 'rule') throw rule.error('Flatten nested selectors before scoping mounted CSS');
      }
      // Keep static loading cues. React Flow's running edges already
      // have a dashed stroke independent of the dashdraw keyframes.
      if (rule.selector === '.otv-spin' || rule.selector === '.animate-spin') {
        rule.append({ prop: 'color', value: 'var(--otv-accent-text)', source: rule.source });
      }
      scopeSelectors(rule);
    });
    root.walkDecls(/^(?:--animate-|(?:-webkit-)?animation(?:-|$))/, decl => {
      decl.remove();
    });
  },
};

export default { plugins: [mountedCss] };
