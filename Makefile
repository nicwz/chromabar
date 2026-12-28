# -*- coding: utf-8-unix -*-

EXTENSION   = chromabar@pakovm-git
PACK_FILE   = $(EXTENSION).shell-extension.zip
INSTALL_DIR = ~/.local/share/gnome-shell/extensions/$(EXTENSION)

check:
	oxlint --deny-warnings *.js tests/*.js
	$(MAKE) test

test:
	gjs -m tests/policy.js

clean:
	rm -f $(PACK_FILE)

install:
	mkdir -p $(INSTALL_DIR)
	cp -f extension.js policy.js stylesheet.css metadata.json COPYING AUTHORS.md $(INSTALL_DIR)
	rm -f $(INSTALL_DIR)/prefs.js $(INSTALL_DIR)/schemas/org.gnome.shell.extensions.chromabar.gschema.xml $(INSTALL_DIR)/schemas/gschemas.compiled

pack:
	$(MAKE) check clean
	gnome-extensions pack --extra-source=policy.js --extra-source=COPYING --extra-source=AUTHORS.md

run:
	dbus-run-session gnome-shell --devkit --wayland

.PHONY: check test clean install pack run
