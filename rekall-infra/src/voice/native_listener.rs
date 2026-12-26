use std::ffi::{CStr, c_char, c_void};

pub(super) type NativeNotify = extern "C" fn(*mut c_void, u8, *const c_char) -> bool;

type Listener<Event> = Box<dyn Fn(Event) -> bool + Send>;

pub(super) fn lend_listener<Event>(listener: Listener<Event>) -> *mut c_void {
    Box::into_raw(Box::new(listener)).cast()
}

pub(super) unsafe fn tell_listener<Event>(context: *mut c_void, event: Event, is_last: bool) -> bool {
    let listener = context.cast::<Listener<Event>>();
    if is_last {
        let taken_back = unsafe { Box::from_raw(listener) };
        return taken_back(event);
    }
    (unsafe { &*listener })(event)
}

pub(super) unsafe fn copied_text(text: *const c_char) -> String {
    unsafe { CStr::from_ptr(text) }.to_string_lossy().into_owned()
}

#[cfg(test)]
#[path = "../../tests/unit/voice/native_listener_tests.rs"]
mod tests;
