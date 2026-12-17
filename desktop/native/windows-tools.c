// Loaded only in the Windows desktop sidecar. Resolve the two stable Node-API
// exports from the host (node.exe or renamed Electron) without a node.lib,
// delay-load hook, network download or per-Electron ABI rebuild.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>

typedef void *napi_env;
typedef void *napi_value;
typedef napi_value (*callback)(napi_env, void *);
typedef int (*create_fn)(napi_env, const char *, size_t, callback, void *, napi_value *);
typedef int (*create_str)(napi_env, const WCHAR *, size_t, napi_value *);
static create_str createString;

static size_t readPath(HKEY hive, const WCHAR *key, WCHAR *out) {
    DWORD bytes = 32768 * sizeof(WCHAR);
    // JS expands references against the inherited PATH, before supplementation.
    if (RegGetValueW(hive, key, L"Path", RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ | RRF_NOEXPAND,
                     NULL, out, &bytes) != ERROR_SUCCESS || !bytes) return 0;
    return wcsnlen(out, bytes / sizeof(WCHAR));
}

static napi_value registryPath(napi_env env, void *info) {
    WCHAR *paths = HeapAlloc(GetProcessHeap(), 0, 65537 * sizeof(WCHAR));
    if (!paths) return NULL;
    size_t n = readPath(HKEY_LOCAL_MACHINE,
        L"SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment", paths);
    if (n) paths[n++] = L';';
    n += readPath(HKEY_CURRENT_USER, L"Environment", paths + n);
    napi_value result = NULL;
    createString(env, paths, n, &result);
    HeapFree(GetProcessHeap(), 0, paths);
    return result;
}

__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
    HMODULE host = GetModuleHandleW(NULL);
    create_fn createFunction = (create_fn)GetProcAddress(host, "napi_create_function");
    createString = (create_str)GetProcAddress(host, "napi_create_string_utf16");
    napi_value reader;
    if (!createFunction || !createString ||
        createFunction(env, "registryPath", 12, registryPath, NULL, &reader)) return exports;

    // libuv's own jobs allow silent breakaway. Nest a job that doesn't, before
    // any tool starts. Only this process owns the unnamed, non-inheritable
    // handle. Leave it open for the OS to close on normal exit or hard kill.
    HANDLE job = CreateJobObjectW(NULL, NULL);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {0};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!job) return exports;
    if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits)) ||
        !AssignProcessToJobObject(job, GetCurrentProcess())) {
        CloseHandle(job);
        return exports;
    }
    return reader;
}
