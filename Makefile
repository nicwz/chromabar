# -*- coding: utf-8-unix -*-

EXTENSION   = chromabar@pakovm-git
PACK_FILE   = $(EXTENSION).shell-extension.zip
INSTALL_DIR = ~/.local/share/gnome-shell/extensions/$(EXTENSION)

check:
	oxlint --deny-warnings *.js tests/*.js
	glib-compile-schemas --strict --dry-run schemas
	$(MAKE) test

test:
	gjs -m tests/policy.js

clean:
	rm -f $(PACK_FILE)

install: schemas/gschemas.compiled
	mkdir -p $(INSTALL_DIR)
	cp -f extension.js policy.js prefs.js metadata.json $(INSTALL_DIR)
	mkdir -p $(INSTALL_DIR)/schemas
	cp -f schemas/*.xml schemas/gschemas.compiled $(INSTALL_DIR)/schemas

schemas/gschemas.compiled: schemas/*.xml
	glib-compile-schemas --strict schemas

pack:
	$(MAKE) check clean
	gnome-extensions pack --extra-source=policy.js

run:
	dbus-run-session gnome-shell --devkit --wayland

.PHONY: check test clean install pack run
