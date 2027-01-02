//! Inspect Chromatic Nadir maps in a portrait window or capture a camera track.

mod capture;
mod motion;
mod stage;

use std::{
    sync::Arc,
    time::{Duration, Instant},
};

use eyre::Result;
use pixels::{Pixels, SurfaceTexture};
use stage::Stage;
use winit::{
    application::ApplicationHandler,
    dpi::PhysicalSize,
    event::{ElementState, MouseButton, WindowEvent},
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    keyboard::{Key, NamedKey},
    window::{Window, WindowAttributes, WindowId},
};

const LAST: u8 = 13;
const TICK: Duration = Duration::from_millis(16);

/// Mesa's Vulkan device selector probes X11 when `DISPLAY` is present.
///
/// Replace this process once so graphics libraries inherit a Wayland-only
/// environment without mutating process-wide state in a running application.
#[cfg(target_os = "linux")]
fn isolate_wayland(env: &impl mockable::Env) -> std::io::Result<()> {
    use std::{env::VarError, os::unix::process::CommandExt};

    if matches!(env.raw("DISPLAY"), Err(VarError::NotPresent)) {
        return Ok(());
    }
    let mut viewer = std::process::Command::new("/proc/self/exe");
    let mut args = std::env::args_os();
    if let Some(name) = args.next() {
        viewer.arg0(name);
    }
    Err(viewer.args(args).env_remove("DISPLAY").exec())
}

/// Detect the version marker supplied by the `WSLg` mount.
#[cfg(target_os = "linux")]
fn is_wslg() -> std::io::Result<bool> {
    use cap_std::{ambient_authority, fs::Dir};

    match Dir::open_ambient_dir("/mnt/wslg", ambient_authority()) {
        Ok(dir) => dir.try_exists("versions.txt"),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

/// Weston on `WSLg` can lose the shared buffers used by client-side borders.
fn window_attributes(size: PhysicalSize<u32>, title: String, on_wslg: bool) -> WindowAttributes {
    Window::default_attributes()
        .with_title(title)
        .with_decorations(!on_wslg)
        .with_inner_size(size)
        .with_min_inner_size(size)
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
enum Command {
    Pan(isize, isize),
    NextStage,
    PreviousStage,
    ToggleAnimation,
    ToggleScroll,
    Quit,
}

/// A Wayland keyboard's physical codes can have different meanings in its keymap.
fn command(key: &Key, state: ElementState, repeat: bool) -> Option<Command> {
    if state == ElementState::Released {
        return None;
    }
    match key.as_ref() {
        Key::Named(NamedKey::ArrowLeft) => Some(Command::Pan(-16, 0)),
        Key::Named(NamedKey::ArrowRight) => Some(Command::Pan(16, 0)),
        Key::Named(NamedKey::ArrowUp) => Some(Command::Pan(0, -16)),
        Key::Named(NamedKey::ArrowDown) => Some(Command::Pan(0, 16)),
        Key::Named(NamedKey::Home) => Some(Command::Pan(0, isize::MAX)),
        Key::Named(NamedKey::End) => Some(Command::Pan(0, isize::MIN)),
        _ if repeat => None,
        Key::Named(NamedKey::PageDown) => Some(Command::NextStage),
        Key::Named(NamedKey::PageUp) => Some(Command::PreviousStage),
        Key::Named(NamedKey::Space) => Some(Command::ToggleScroll),
        Key::Character("a" | "A") => Some(Command::ToggleAnimation),
        Key::Named(NamedKey::Escape) => Some(Command::Quit),
        _ => None,
    }
}

struct Viewer {
    window: Arc<Window>,
    pixels: Pixels<'static>,
    stage: Stage,
    number: u8,
    next_step: Instant,
    tick: u32,
    scrolling: bool,
    animated: bool,
}

impl Viewer {
    /// Keep the native window title stable while the camera moves.
    fn title(number: u8, stage: &Stage) -> String {
        format!("Chromatic Nadir  |  {number:02}  {}", stage.name)
    }

    /// Create a virtual portrait screen at native resolution.
    fn open(events: &ActiveEventLoop) -> Result<Self> {
        let stage = Stage::load(1)?;
        let size = PhysicalSize::new(u32::try_from(stage::WIDTH)?, u32::try_from(stage::HEIGHT)?);
        #[cfg(target_os = "linux")]
        let on_wslg = is_wslg()?;
        #[cfg(not(target_os = "linux"))]
        let on_wslg = false;
        let attributes = window_attributes(size, Self::title(1, &stage), on_wslg);
        let window = Arc::new(events.create_window(attributes)?);
        let actual = window.inner_size();
        let surface = SurfaceTexture::new(actual.width, actual.height, Arc::clone(&window));
        let pixels = Pixels::new(size.width, size.height, surface)?;
        window.request_redraw();
        Ok(Self {
            window,
            pixels,
            stage,
            number: 1,
            next_step: Instant::now(),
            tick: 0,
            scrolling: false,
            animated: true,
        })
    }

    /// Switching maps always starts paused at launch.
    fn select(&mut self, number: u8) -> Result<()> {
        self.stage = Stage::load(number)?;
        self.number = number;
        self.window.set_title(&Self::title(number, &self.stage));
        self.tick = 0;
        self.scrolling = false;
        self.next_step = Instant::now();
        Ok(())
    }

    /// Apply a single navigation or playback command.
    fn apply(&mut self, action: Command, events: &ActiveEventLoop) -> Result<()> {
        match action {
            Command::Pan(dx, dy) => self.stage.pan(dx, dy),
            Command::NextStage => self.select(if self.number == LAST {
                1
            } else {
                self.number + 1
            })?,
            Command::PreviousStage => self.select(if self.number == 1 {
                LAST
            } else {
                self.number - 1
            })?,
            Command::ToggleAnimation => self.animated = !self.animated,
            Command::ToggleScroll => self.scrolling = !self.scrolling,
            Command::Quit => {
                events.exit();
                return Ok(());
            }
        }
        self.window.request_redraw();
        Ok(())
    }

    /// Skip zero-sized surfaces while minimized.
    fn handle(&mut self, event: &WindowEvent, events: &ActiveEventLoop) -> Result<()> {
        match event {
            WindowEvent::RedrawRequested => {
                self.stage.draw(self.pixels.frame_mut(), self.tick);
                self.window.pre_present_notify();
                self.pixels.render()?;
            }
            WindowEvent::Resized(size) if size.width > 0 && size.height > 0 => {
                self.pixels.resize_surface(size.width, size.height)?;
                self.window.request_redraw();
            }
            WindowEvent::KeyboardInput { event: key, .. } => {
                if let Some(action) = command(&key.logical_key, key.state, key.repeat) {
                    self.apply(action, events)?;
                }
            }
            WindowEvent::MouseInput {
                state: ElementState::Pressed,
                button: MouseButton::Left,
                ..
            } if !self.window.is_decorated() => self.window.drag_window()?,
            WindowEvent::CloseRequested => events.exit(),
            _ => {}
        }
        Ok(())
    }

    /// Never accumulate missed frames while the display is stalled.
    fn schedule(&mut self, now: Instant) -> ControlFlow {
        if !self.animated && !self.scrolling {
            return ControlFlow::Wait;
        }
        if now >= self.next_step {
            if self.animated {
                self.tick = self.tick.wrapping_add(1);
            }
            if self.scrolling {
                self.stage.pan(0, -2);
                self.scrolling = self.stage.y() > 0;
            }
            self.window.request_redraw();
            self.next_step = now + TICK;
        }
        ControlFlow::WaitUntil(self.next_step)
    }
}

#[derive(Default)]
struct App {
    viewer: Option<Viewer>,
    failure: Option<eyre::Report>,
}

impl App {
    /// Return event-loop errors through main.
    fn fail(&mut self, events: &ActiveEventLoop, error: eyre::Report) {
        self.failure = Some(error);
        events.exit();
    }
}

impl ApplicationHandler for App {
    fn resumed(&mut self, events: &ActiveEventLoop) {
        if self.viewer.is_none() {
            match Viewer::open(events) {
                Ok(viewer) => self.viewer = Some(viewer),
                Err(error) => self.fail(events, error),
            }
        }
    }

    fn window_event(&mut self, events: &ActiveEventLoop, _id: WindowId, event: WindowEvent) {
        if let Some(viewer) = &mut self.viewer
            && let Err(error) = viewer.handle(&event, events)
        {
            self.fail(events, error);
        }
    }

    fn about_to_wait(&mut self, events: &ActiveEventLoop) {
        if let Some(viewer) = &mut self.viewer {
            events.set_control_flow(viewer.schedule(Instant::now()));
        }
    }
}

fn main() -> Result<()> {
    let mut args = std::env::args_os().skip(1);
    if args.next().is_some_and(|arg| arg == "capture") {
        return capture::run(args, std::io::stdin().lock(), std::io::stdout().lock());
    }
    #[cfg(target_os = "linux")]
    isolate_wayland(&mockable::DefaultEnv)?;
    let mut app = App::default();
    EventLoop::new()?.run_app(&mut app)?;
    app.failure.map_or(Ok(()), Err)
}

#[cfg(test)]
mod tests {
    //! Check window and keyboard behaviour independently of the host desktop.

    use rstest::rstest;

    use super::*;

    #[rstest]
    #[case::wslg(true, false)]
    #[case::desktop(false, true)]
    fn initial_window_frame(#[case] on_wslg: bool, #[case] decorated: bool) {
        let size = PhysicalSize::new(480, 640);
        let attributes = window_attributes(size, String::from("Stage 1"), on_wslg);
        assert_eq!(
            attributes.decorations, decorated,
            "choose the correct frame before creating a window on WSLg={on_wslg}"
        );
        assert_eq!(
            attributes.inner_size,
            Some(size.into()),
            "decoration policy must preserve the 480 by 640 playfield"
        );
    }

    #[rstest]
    #[case(Key::Named(NamedKey::ArrowRight), false, Some(Command::Pan(16, 0)))]
    #[case(Key::Named(NamedKey::ArrowRight), true, Some(Command::Pan(16, 0)))]
    #[case(Key::Named(NamedKey::ArrowLeft), true, Some(Command::Pan(-16, 0)))]
    #[case(Key::Named(NamedKey::PageDown), false, Some(Command::NextStage))]
    #[case(Key::Named(NamedKey::PageDown), true, None)]
    #[case(Key::Named(NamedKey::Space), true, None)]
    #[case(Key::Character("a".into()), false, Some(Command::ToggleAnimation))]
    #[case(Key::Character("A".into()), true, None)]
    #[case(Key::Named(NamedKey::Escape), false, Some(Command::Quit))]
    fn logical_input(#[case] key: Key, #[case] repeat: bool, #[case] expected: Option<Command>) {
        assert_eq!(
            command(&key, ElementState::Pressed, repeat),
            expected,
            "unexpected binding for {key:?} with repeat={repeat}"
        );
        assert_eq!(
            command(&key, ElementState::Released, repeat),
            None,
            "releasing {key:?} must never pan or quit"
        );
    }
}
