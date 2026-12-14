// The actions that OpenCOR and OpenCOR's Web app support, each of which is shown as an opencor:// link (for OpenCOR), a
// web+opencor:// link (for OpenCOR's Web app, when installed), and a link to OpenCOR's Web app with the action in its
// query string.
// Note #1: the file paths of an openFiles action must be separated by an encoded "|" (i.e. "%7C"). Indeed, a
//          web+opencor:// link gets encoded by the Web browser and then decoded (once) by OpenCOR's Web app, so a "|"
//          would reach OpenCOR's Web app as a "|" while an encoded "|" reaches it as an encoded "|".
// Note #2: OpenCOR's Web app can also be given a data URL in the hash of its URL (e.g.,
//          "?opencor://openFile/#data:..."), which keeps it from being sent to the server, but we keep things simple
//          here.

const GITHUB_MODELS = 'https://raw.githubusercontent.com/opencor/webapp/refs/heads/main/tests/models';
const LORENZ_FILES = ['lorenz.cellml', 'lorenz.sedml', 'lorenz.omex'].map((fileName) => `${GITHUB_MODELS}/${fileName}`);
const PMR_OMEX =
  'https://models.physiomeproject.org/workspace/b7c/rawfile/e0ae8d2d56aaaa091e23e1ee7e84cacbda1dfb6b/lorenz.omex';
const CELLML_DATA_URL =
  'data:application/x.vnd.zip-cellml+zip;base64,UEsDBBQAAAAIAOBmg1uv8EVkigEAADoKAAANABwAbG9yZW56LmNlbGxtbFVUCQADU3wvadiJgWl1eAsAAQT3AQAABBQAAADdVstuwjAQvPMVUXrgloVWagGF8APwDZUBA5b8SBNDgK/vxsQVlWyHEi4lhyja2ZndtUeO09lR8OhAi5IpOe0Pk0F/lvVSodaUR5IIOo3nqqDyHEeYKMtpvNM6nwBUVZWsKOeCJ6rYwuUTkP/SZE4uoVsIWS/CJ10pkStJpW4KC8Jkgxn8QApGlpw2sI6jvWQaW1ozQWU9AKdlGYOLwjCTEf55IHyP3GHciBwfIXJ6hMi5i8jAqpRsK0gHpdeRVSp2qotO8o7PhxVbUn1LV4LoncNn1ZuxzHA8HsECU8xrMb/yhmGTPOen3zETp1/giHqyDbZmm42DY7AljuyGDLximU4B3242+Ok19eimpuCbLTSFxnUufWNgGeOVQK8BbYMLJvc+fVvj5Ne3KZ6ZDeyd2wW4g0/gCs8i3ueK0K61bnnIUrbbwH7eUqO1yetaeEiFq9nEc0tTvqVsB/+4P09rUs8K/1OTho+usCMe0V/9w2xvMeDqjkdnCvW/uLmYwc/NDK+GYO6GWe8bUEsBAh4DFAAAAAgA4GaDW6/wRWSKAQAAOgoAAA0AGAAAAAAAAQAAAO2BAAAAAGxvcmVuei5jZWxsbWxVVAUAA1N8L2l1eAsAAQT3AQAABBQAAABQSwUGAAAAAAEAAQBTAAAA0QEAAAAA';
const OMEX_DATA_URL =
  'data:application/zip;base64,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';

const sections = [
  {
    title: 'Dialogs',
    actions: [{ action: 'openSettingsDialog' }, { action: 'openAboutDialog' }]
  },
  {
    title: 'openFile with a URL',
    actions: [
      {
        action: `openFile/${GITHUB_MODELS}/lorenz.cellml`,
        label: 'openFile/https://.../lorenz.cellml',
        source: { href: `${GITHUB_MODELS}/lorenz.cellml`, label: 'CellML file on GitHub' }
      },
      {
        action: `openFile/${GITHUB_MODELS}/lorenz.sedml`,
        label: 'openFile/https://.../lorenz.sedml',
        source: { href: `${GITHUB_MODELS}/lorenz.sedml`, label: 'SED-ML file on GitHub' }
      },
      {
        action: `openFile/${GITHUB_MODELS}/lorenz.omex`,
        label: 'openFile/https://.../lorenz.omex',
        source: { href: `${GITHUB_MODELS}/lorenz.omex`, label: 'OMEX file on GitHub' }
      },
      {
        action: `openFile/${PMR_OMEX}`,
        label: 'openFile/https://.../PMR file',
        source: { href: PMR_OMEX, label: 'PMR file' }
      }
    ]
  },
  {
    title: 'openFile with a data URL',
    actions: [
      {
        action: `openFile/${CELLML_DATA_URL}`,
        label: 'openFile/data:application/x.vnd.zip-cellml+zip;base64,...',
        source: { href: `${GITHUB_MODELS}/lorenz.cellml`, label: 'CellML file on GitHub' }
      },
      {
        action: `openFile/${OMEX_DATA_URL}`,
        label: 'openFile/data:application/zip;base64,...',
        source: { href: `${GITHUB_MODELS}/lorenz.omex`, label: 'OMEX file on GitHub' }
      }
    ]
  },
  {
    title: 'openFiles',
    actions: [
      {
        action: `openFiles/${LORENZ_FILES.join('%7C')}`,
        label: 'openFiles/https://.../lorenz.cellml%7Chttps://.../lorenz.sedml%7Chttps://.../lorenz.omex'
      }
    ]
  }
];

// Some helper functions to create elements.

const element = (tagName, properties = {}, children = []) => {
  const res = document.createElement(tagName);

  Object.assign(res, properties);

  res.append(...children);

  return res;
};

const link = (href, text) => {
  return element('a', { href }, [text]);
};

// Render our actions, using the given URL for OpenCOR's Web app.

const webAppUrlInput = document.getElementById('webAppUrl');
const actionsElement = document.getElementById('actions');

const render = () => {
  const webAppUrl = webAppUrlInput.value.trim() || webAppUrlInput.placeholder;

  actionsElement.replaceChildren(
    ...sections.map((section) => {
      // Only show a source column if at least one of the actions of the section has a source.

      const hasSources = section.actions.some((action) => action.source);

      return element('section', {}, [
        element('h2', {}, [section.title]),
        element('table', {}, [
          element('thead', {}, [
            element('tr', {}, [
              element('th', {}, ['Action']),
              element('th', {}, ['Native']),
              element('th', {}, ['Web app (installed)']),
              element('th', {}, ['Web app']),
              ...(hasSources ? [element('th', {}, ['Source'])] : [])
            ])
          ]),
          element(
            'tbody',
            {},
            section.actions.map((action) => {
              return element('tr', {}, [
                element('td', {}, [element('code', {}, [action.label ?? action.action])]),
                element('td', {}, [link(`opencor://${action.action}`, 'opencor://')]),
                element('td', {}, [link(`web+opencor://${action.action}`, 'web+opencor://')]),
                element('td', {}, [link(`${webAppUrl}?opencor://${action.action}`, '?opencor://')]),
                ...(hasSources
                  ? [element('td', {}, action.source ? [link(action.source.href, action.source.label)] : [])]
                  : [])
              ]);
            })
          )
        ])
      ]);
    })
  );
};

webAppUrlInput.addEventListener('input', render);

render();
