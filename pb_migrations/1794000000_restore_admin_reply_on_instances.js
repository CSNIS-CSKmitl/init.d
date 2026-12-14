/// <reference path="../pb_data/types.d.ts" />

// Restore admin_reply and admin_reply_at on instances so admin replies persist in PocketBase.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId("instances");

    for (const definition of [
      { name: "admin_reply", type: "text", required: false, max: 4096 },
      { name: "admin_reply_at", type: "date", required: false },
    ]) {
      if (!collection.fields.getByName(definition.name)) {
        collection.fields.add(definition);
      }
    }

    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId("instances");

    for (const fieldName of ["admin_reply", "admin_reply_at"]) {
      if (collection.fields.getByName(fieldName)) {
        collection.fields.removeByName(fieldName);
      }
    }

    app.save(collection);
  },
);
