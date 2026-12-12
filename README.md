# Earth Explorer

A standalone static website with a NASA Earth globe, searchable articles and seven topic pages.

Run a local preview from this folder.

```sh
python -m http.server 3001
```

Open http://localhost:3001. For a separate Vercel project, import this repository and use the **Other** framework preset. The repository root contains `index.html` and requires no build command.

The globe is adapted from the [NASA Earth with Clouds model](https://science.nasa.gov/resource/earth-with-clouds-3d-model/). The [model-viewer](https://github.com/google/model-viewer) license is bundled in `vendor/`. Articles link to their sources.
