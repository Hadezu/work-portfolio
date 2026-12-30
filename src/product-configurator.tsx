import { useEffect, useRef, useState } from 'react';
import { useLocale } from './locale';
import { configuratorCopy } from './product-configurator-copy';
import { configuratorPaths, optionIssue, type CatalogProduct, type Configuration, type DemoQuote, type ProductCatalog } from './product-configurator-contract';
import { fetchConfigurator, isCatalog, isCatalogVersion, isQuote } from './product-configurator-response';
import './product-configurator.css';

type Action = 'quote' | 'invalid' | 'stale';
type ErrorCode = keyof typeof configuratorCopy.en.messages;
type Result = { status: number; error?: ErrorCode; catalogVersion?: string; quote?: DemoQuote };

function availableSelection(product: CatalogProduct, current: Configuration['options'] = {}) {
  const options: Configuration['options'] = {};
  for (const group of product.groups) {
    const valid = group.options.filter(option => !optionIssue(option, options));
    options[group.id] = (valid.find(option => option.id === current[group.id]) ?? valid[0]).id;
  }
  return options;
}

export default function ProductConfigurator({ downloadQuote }: { downloadQuote: (quote: DemoQuote) => void }) {
  const locale = useLocale();
  const copy = configuratorCopy[locale];
  const [catalog, setCatalog] = useState<ProductCatalog | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [productId, setProductId] = useState('');
  const [options, setOptions] = useState<Configuration['options']>({});
  const [result, setResult] = useState<Result | null>(null);
  const [example, setExample] = useState<Result | null>(null);
  const [running, setRunning] = useState<Action | null>(null);
  const [catalogChanged, setCatalogChanged] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const product = catalog?.products.find(item => item.id === productId);
  const disabled = !!running || catalogChanged;

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    async function loadCatalog() {
      try {
        const { status, data } = await fetchConfigurator(configuratorPaths.catalog, controller);
        if (disposed) return;
        if (status !== 200 || !isCatalog(data)) {
          setLoadError(true);
          return;
        }
        const firstProduct = data.products[0];
        setProductId(firstProduct.id);
        setOptions(availableSelection(firstProduct));
        setCatalog(data);
      } catch {
        if (!disposed) setLoadError(true);
      }
    }
    void loadCatalog();
    return () => {
      disposed = true;
      controller.abort();
    };
  }, [loadAttempt]);

  useEffect(() => () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
  }, []);

  const reload = () => {
    if (activeRequest.current) return;
    setCatalog(null);
    setResult(null);
    setExample(null);
    setCatalogChanged(false);
    setLoadError(false);
    setLoadAttempt(attempt => attempt + 1);
  };

  const run = async (action: Action) => {
    if (!catalog || !product || catalogChanged || activeRequest.current) return;
    const selection: Configuration = { catalogVersion: catalog.catalogVersion, productId, options };
    const body = action === 'invalid' ? {
      ...selection,
      productId: 'desk',
      options: { size: 'compact', finish: 'laminate', cable: 'port' },
    } : action === 'stale' ? { ...selection, catalogVersion: 'pim-demo/0' } : selection;

    const controller = new AbortController();
    activeRequest.current = controller;
    setRunning(action);
    const report = action === 'quote' ? setResult : setExample;
    report(null);
    try {
      const { status, data } = await fetchConfigurator(
        action === 'invalid' ? configuratorPaths.validate : configuratorPaths.quote,
        controller,
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
      );
      if (activeRequest.current !== controller) return;
      if (action === 'quote' && status === 200 && isQuote(data, selection)) {
        report({ status, quote: data });
      } else {
        const failure = data as { error?: ErrorCode; catalogVersion?: string } | null;
        const error = status >= 400 ? failure?.error : undefined;
        const responseVersion = status === 409 && error === 'stale_catalog' && isCatalogVersion(failure?.catalogVersion)
          ? failure.catalogVersion : undefined;
        if (responseVersion && responseVersion !== catalog.catalogVersion) {
          setCatalogChanged(true);
          setResult(null);
        }
        report({
          status, catalogVersion: responseVersion,
          error: typeof error === 'string' && Object.hasOwn(copy.messages, error) ? error : undefined,
        });
      }
    } catch {
      if (activeRequest.current === controller) report({ status: 0 });
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setRunning(null);
      }
    }
  };

  const quote = result?.quote;
  const price = quote && new Intl.NumberFormat(locale === 'pl' ? 'pl-PL' : 'en-GB', {
    style: 'currency', currency: quote.currency, currencyDisplay: 'code',
  }).format(quote.totalCents / 100);

  return (
    <section className="api-workspace shell product-configurator" id="product-configurator" aria-labelledby="product-configurator-title" tabIndex={-1}>
      <div className="workspace-top">
        <div>
          <h2 id="product-configurator-title">{copy.title}</h2>
          <p>{copy.intro}</p>
        </div>
      </div>
      <p className="product-configurator-note">{copy.demo}</p>
      {!catalog || !product ? (
        <div>
          <p role="status">{loadError ? copy.loadError : copy.loading}</p>
          {loadError && <button className="button secondary" type="button" aria-disabled={!!running} onClick={reload}>{copy.retryCatalog}</button>}
        </div>
      ) : (
        <>
          <div className="product-configurator-grid">
            <form onSubmit={event => { event.preventDefault(); void run('quote'); }}>
              <fieldset aria-label={copy.title}>
                <label>
                  {copy.product}
                  <select value={productId} disabled={disabled} onChange={event => {
                    const next = catalog.products.find(item => item.id === event.target.value);
                    if (!next) return;
                    setProductId(next.id);
                    setOptions(availableSelection(next));
                    setResult(null);
                  }}>
                    {catalog.products.map(item => <option value={item.id} key={item.id}>{item.label[locale]}</option>)}
                  </select>
                </label>
                {product.groups.map(group => (
                  <label key={group.id}>
                    {group.label[locale]}
                    <select value={options[group.id]} disabled={disabled} onChange={event => {
                      setOptions(availableSelection(product, { ...options, [group.id]: event.target.value }));
                      setResult(null);
                    }}>
                      {group.options.map(option => {
                        const blocked = !!optionIssue(option, options);
                        return <option value={option.id} key={option.id} disabled={blocked}>{option.label[locale]}{blocked ? ' (' + copy.unavailable + ')' : ''}</option>;
                      })}
                    </select>
                  </label>
                ))}
                <button className="button primary" type="submit" aria-disabled={disabled}>{copy.calculate}</button>
              </fieldset>
            </form>
            <div className="product-configurator-response">
              <h3>{copy.response}</h3>
              <div role="status" data-testid="product-configurator-result">
                {running === 'quote' ? <p>{copy.checking}</p> : result ? (
                  <>
                    {result.status > 0 && <code data-testid="product-configurator-http">HTTP {result.status}</code>}
                    <p><strong>{quote ? copy.accepted : result.error ? copy.messages[result.error] : copy.requestError}</strong></p>
                    {quote && <dl>
                      <div><dt>{copy.price}</dt><dd className="product-configurator-price">{price}</dd></div>
                      <div><dt>{copy.leadTime}</dt><dd>{copy.days(quote.leadTimeDays)}</dd></div>
                      <div><dt>{copy.version}</dt><dd><code>{quote.catalogVersion}</code></dd></div>
                    </dl>}
                    {result.catalogVersion && <p>{copy.version} <code>{result.catalogVersion}</code></p>}
                  </>
                ) : <p>{catalogChanged ? copy.catalogChanged : copy.waiting}</p>}
              </div>
              {quote && <button className="button secondary" type="button" onClick={() => downloadQuote(quote)}>{copy.download}</button>}
              {(catalogChanged || result?.status === 409) && (
                <button className="button secondary" type="button" aria-disabled={!!running} onClick={reload}>{copy.retryCatalog}</button>
              )}
            </div>
          </div>
          <div className="product-configurator-examples">
            <h3>{copy.examples}</h3>
            <div className="product-configurator-example-actions">
              <div>
                <button className="button secondary" type="button" aria-disabled={disabled} onClick={() => void run('invalid')}>{copy.invalid}</button>
                <p>{copy.invalidDescription}</p>
              </div>
              <div>
                <button className="button secondary" type="button" aria-disabled={disabled} onClick={() => void run('stale')}>{copy.stale}</button>
                <p>{copy.staleDescription}</p>
              </div>
            </div>
            <div role="status" data-testid="product-configurator-example-result">
              {running && running !== 'quote' ? <p>{copy.checking}</p> : example && (
                <p>
                  {example.status > 0 && <code data-testid="product-configurator-example-http">HTTP {example.status}</code>}{' '}
                  <strong>{example.error ? copy.messages[example.error] : copy.requestError}</strong>
                  {example.catalogVersion && <> {copy.version} <code>{example.catalogVersion}</code></>}
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
