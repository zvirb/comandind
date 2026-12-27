/*
 * Makes the fluid solver of Ubuntu's Blender 4.0 work with Python 3.12. It
 * registers itself after Python has started, which 3.12 refuses, and it leaves
 * an error behind when it asks for a grid that isn't there yet.
 * Built and loaded by make.sh. (Blender's own `bpy` packages can't simulate:
 * their LevelsetGrid lacks setConst.)
 */
#define _GNU_SOURCE
#include <Python.h>
#include <dlfcn.h>
#include <string.h>

int PyImport_AppendInittab(const char *name, PyObject *(*init)(void)) {
    if (!Py_IsInitialized()) {
        int (*real)(const char *, PyObject *(*)(void)) = dlsym(RTLD_NEXT, "PyImport_AppendInittab");
        return real(name, init);
    }
    PyGILState_STATE state = PyGILState_Ensure();
    PyObject *module = init();
    if (module) PyDict_SetItemString(PyImport_GetModuleDict(), name, module);
    PyGILState_Release(state);
    return module ? 0 : -1;
}

PyObject *PyObject_GetAttrString(PyObject *object, const char *name) {
    static PyObject *(*real)(PyObject *, const char *);
    if (!real) real = dlsym(RTLD_NEXT, "PyObject_GetAttrString");
    PyObject *found = real(object, name);
    if (!found && strcmp(name, "getDataPointer") == 0) PyErr_Clear();
    return found;
}
