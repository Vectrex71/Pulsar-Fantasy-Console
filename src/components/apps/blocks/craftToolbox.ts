import * as Blockly from 'blockly';
import type { CraftTheme } from '../../../types/craft';

const numShadow = (n: number) => ({
  shadow: { type: 'math_number', fields: { NUM: n } },
});

const textShadow = (s: string) => ({
  shadow: { type: 'text', fields: { TEXT: s } },
});

export const CRAFT_TOOLBOX: Blockly.utils.toolbox.ToolboxDefinition = {
  kind: 'categoryToolbox',
  contents: [
    // 1. EVENTS
    {
      kind: 'category',
      name: 'Events',
      colour: '#D9820B',
      contents: [
        { kind: 'block', type: 'craft_event_start' },
        { kind: 'block', type: 'craft_event_scene_enter' },
        { kind: 'block', type: 'craft_event_scene_named_enter' },
        { kind: 'block', type: 'craft_event_scene_exit' },
        { kind: 'block', type: 'craft_event_tick' },
        { kind: 'block', type: 'craft_event_key' },
        { kind: 'block', type: 'craft_event_key_up' },
        { kind: 'block', type: 'craft_event_gamepad' },
        { kind: 'block', type: 'craft_event_click' },
        { kind: 'block', type: 'craft_event_actor_clicked' },
        { kind: 'block', type: 'craft_event_broadcast' },
        { kind: 'block', type: 'craft_broadcast' },
        { kind: 'block', type: 'craft_import_script' },
        { kind: 'block', type: 'craft_event_collision' },
        { kind: 'block', type: 'craft_collision_actor' },
      ],
    },
    // 2. ACTORS & LOOKS
    {
      kind: 'category',
      name: 'Actors',
      colour: '#2563EB',
      contents: [
        {
          kind: 'block',
          type: 'craft_spawn_actor',
          inputs: {
            X: numShadow(320),
            Y: numShadow(176),
            SIZE: numShadow(16),
          },
        },
        {
          kind: 'block',
          type: 'craft_clone_actor',
          inputs: { TARGET: textShadow('enemy_2') },
        },
        { kind: 'block', type: 'craft_set_actor_sprite' },
        { kind: 'block', type: 'craft_actor_play_state' },
        {
          kind: 'block',
          type: 'craft_actor_play_state_expr',
          inputs: { STATE: textShadow('walk') },
        },
        { kind: 'block', type: 'craft_actor_anim_state' },
        { kind: 'block', type: 'craft_actor_anim_finished' },
        {
          kind: 'block',
          type: 'craft_actor_play_anim',
          inputs: { FPS: numShadow(8) },
        },
        { kind: 'block', type: 'craft_actor_stop_anim' },
        {
          kind: 'block',
          type: 'craft_actor_set_frame',
          inputs: { FRAME: numShadow(1) },
        },
        { kind: 'block', type: 'craft_actor_next_frame' },
        { kind: 'block', type: 'craft_actor_frame' },
        { kind: 'block', type: 'craft_actor_frame_count' },
        { kind: 'block', type: 'craft_actor_is_animating' },
        { kind: 'block', type: 'craft_set_actor_visible' },
        {
          kind: 'block',
          type: 'craft_set_actor_size',
          inputs: { SIZE: numShadow(16) },
        },
        {
          kind: 'block',
          type: 'craft_change_actor_size',
          inputs: { DELTA: numShadow(8) },
        },
        {
          kind: 'block',
          type: 'craft_actor_scale_xy',
          inputs: { SX: numShadow(1.2), SY: numShadow(0.8) },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_opacity',
          inputs: { OPACITY: numShadow(100) },
        },
        {
          kind: 'block',
          type: 'craft_actor_flash',
          inputs: { SEC: numShadow(0.12) },
        },
        {
          kind: 'block',
          type: 'craft_actor_tint',
          inputs: { STRENGTH: numShadow(65) },
        },
        { kind: 'block', type: 'craft_actor_clear_tint' },
        {
          kind: 'block',
          type: 'craft_actor_afterimage',
          inputs: { FADE: numShadow(0.22) },
        },
        { kind: 'block', type: 'craft_set_actor_flip' },
        {
          kind: 'block',
          type: 'craft_set_actor_angle',
          inputs: { ANGLE: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_turn_actor',
          inputs: { DEG: numShadow(15) },
        },
        { kind: 'block', type: 'craft_point_towards' },
        {
          kind: 'block',
          type: 'craft_attach_actor',
          inputs: { DX: numShadow(-14), DY: numShadow(0) },
        },
        { kind: 'block', type: 'craft_detach_actor' },
        {
          kind: 'block',
          type: 'craft_actor_say',
          inputs: { TEXT: textShadow('Hello!'), SEC: numShadow(2) },
        },
        { kind: 'block', type: 'craft_actor_clear_say' },
        { kind: 'block', type: 'craft_actor_layer' },
        { kind: 'block', type: 'craft_actor_set_tag' },
        { kind: 'block', type: 'craft_actor_tag' },
        {
          kind: 'block',
          type: 'craft_actor_set_data',
          inputs: {
            ACTOR: textShadow('enemy'),
            KEY: textShadow('hp'),
            VAL: numShadow(3),
          },
        },
        {
          kind: 'block',
          type: 'craft_actor_change_data',
          inputs: {
            ACTOR: textShadow('enemy'),
            KEY: textShadow('hp'),
            DELTA: numShadow(-1),
          },
        },
        {
          kind: 'block',
          type: 'craft_actor_get_data',
          inputs: {
            ACTOR: textShadow('enemy'),
            KEY: textShadow('hp'),
          },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_hitbox',
          inputs: {
            W: numShadow(12),
            H: numShadow(14),
            OX: numShadow(0),
            OY: numShadow(1),
          },
        },
        { kind: 'block', type: 'craft_clear_actor_hitbox' },
        {
          kind: 'block',
          type: 'craft_fire_projectile',
          inputs: {
            ANGLE: numShadow(0),
            SPEED: numShadow(9),
            LIFE: numShadow(1.6),
          },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_lifetime',
          inputs: { LIFE: numShadow(1.6) },
        },
        {
          kind: 'block',
          type: 'craft_actor_invulnerable',
          inputs: { SEC: numShadow(1.2) },
        },
        { kind: 'block', type: 'craft_remove_actor' },
        {
          kind: 'block',
          type: 'craft_remove_actor_expr',
          inputs: { ACTOR: textShadow('enemy') },
        },
        { kind: 'block', type: 'craft_clear_actors' },
      ],
    },
    // 3. MOTION & PHYSICS
    {
      kind: 'category',
      name: 'Motion',
      colour: '#0284C7',
      contents: [
        {
          kind: 'block',
          type: 'craft_set_actor_pos',
          inputs: { X: numShadow(320), Y: numShadow(180) },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_xy',
          inputs: { VAL: numShadow(320) },
        },
        {
          kind: 'block',
          type: 'craft_move_actor',
          inputs: { DX: numShadow(4), DY: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_move_steps',
          inputs: { STEPS: numShadow(5) },
        },
        {
          kind: 'block',
          type: 'craft_glide_actor',
          inputs: { X: numShadow(320), Y: numShadow(180), SEC: numShadow(0.6) },
        },
        { kind: 'block', type: 'craft_go_to_target' },
        {
          kind: 'block',
          type: 'craft_set_actor_vel',
          inputs: { VX: numShadow(0), VY: numShadow(-7) },
        },
        {
          kind: 'block',
          type: 'craft_change_actor_vel',
          inputs: { DVX: numShadow(0), DVY: numShadow(0.5) },
        },
        {
          kind: 'block',
          type: 'craft_thrust_actor',
          inputs: { SPEED: numShadow(0.35) },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_friction',
          inputs: { FRICTION: numShadow(0.08) },
        },
        {
          kind: 'block',
          type: 'craft_set_world_gravity',
          inputs: { GX: numShadow(0), GY: numShadow(0.35) },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_gravity',
          inputs: { GRAVITY: numShadow(0.35) },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_gravity_xy',
          inputs: { GX: numShadow(0), GY: numShadow(0.35) },
        },
        {
          kind: 'block',
          type: 'craft_set_actor_restitution',
          inputs: { REST: numShadow(0.6) },
        },
        { kind: 'block', type: 'craft_collide_solid_tiles' },
        { kind: 'block', type: 'craft_is_grounded' },
        { kind: 'block', type: 'craft_set_actor_platform' },
        {
          kind: 'block',
          type: 'craft_actor_patrol',
          inputs: {
            X1: numShadow(120),
            Y1: numShadow(220),
            X2: numShadow(320),
            Y2: numShadow(220),
            SPEED: numShadow(1.5),
          },
        },
        { kind: 'block', type: 'craft_stop_actor_patrol' },
        { kind: 'block', type: 'craft_set_actor_bounce' },
        { kind: 'block', type: 'craft_set_actor_wrap' },
        { kind: 'block', type: 'craft_keep_in_bounds' },
        {
          kind: 'block',
          type: 'craft_push_towards',
          inputs: { X: numShadow(320), Y: numShadow(180), SPEED: numShadow(4) },
        },
        { kind: 'block', type: 'craft_actor_prop' },
        { kind: 'block', type: 'craft_stage_size' },
        { kind: 'block', type: 'craft_world_size' },
      ],
    },
    // 4. SCENE, PEN & FX
    {
      kind: 'category',
      name: 'Scene & FX',
      colour: '#7C3AED',
      contents: [
        { kind: 'block', type: 'craft_switch_scene' },
        { kind: 'block', type: 'craft_step_scene' },
        { kind: 'block', type: 'craft_restart_scene' },
        { kind: 'block', type: 'craft_current_scene_name' },
        { kind: 'block', type: 'craft_current_scene_index' },
        { kind: 'block', type: 'craft_scene_count' },
        { kind: 'block', type: 'craft_is_scene_active' },
        { kind: 'block', type: 'craft_set_bg_color' },
        { kind: 'block', type: 'craft_set_backdrop' },
        { kind: 'block', type: 'craft_color_cycle_toggle' },
        {
          kind: 'block',
          type: 'craft_color_cycle_speed',
          inputs: { FPS: numShadow(8) },
        },
        { kind: 'block', type: 'craft_color_cycle_all' },
        {
          kind: 'block',
          type: 'craft_set_parallax',
          inputs: { PX: numShadow(50), PY: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_set_parallax_layer',
          inputs: { LAYER: numShadow(1), PX: numShadow(30), PY: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_camera_follow',
          inputs: { SMOOTH: numShadow(0.18) },
        },
        {
          kind: 'block',
          type: 'craft_camera_lookahead',
          inputs: { PX: numShadow(80) },
        },
        {
          kind: 'block',
          type: 'craft_camera_set_pos',
          inputs: { X: numShadow(0), Y: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_camera_move',
          inputs: { DX: numShadow(4), DY: numShadow(0) },
        },
        { kind: 'block', type: 'craft_camera_stop' },
        { kind: 'block', type: 'craft_camera_prop' },
        {
          kind: 'block',
          type: 'craft_set_checkpoint',
          inputs: { X: numShadow(120), Y: numShadow(200) },
        },
        { kind: 'block', type: 'craft_respawn_checkpoint' },
        { kind: 'block', type: 'craft_checkpoint_prop' },
        {
          kind: 'block',
          type: 'craft_camera_shake',
          inputs: { PX: numShadow(6), SEC: numShadow(0.25) },
        },
        {
          kind: 'block',
          type: 'craft_screen_flash',
          inputs: { SEC: numShadow(0.18) },
        },
        {
          kind: 'block',
          type: 'craft_hitstop',
          inputs: { SEC: numShadow(0.06) },
        },
        {
          kind: 'block',
          type: 'craft_set_time_scale',
          inputs: { PCT: numShadow(100) },
        },
        {
          kind: 'block',
          type: 'craft_set_ambient_darkness',
          inputs: { PCT: numShadow(70) },
        },
        {
          kind: 'block',
          type: 'craft_draw_light',
          inputs: {
            X: numShadow(320),
            Y: numShadow(180),
            R: numShadow(90),
            STRENGTH: numShadow(100),
          },
        },
        { kind: 'block', type: 'craft_set_crt' },
        {
          kind: 'block',
          type: 'craft_draw_hud_text',
          inputs: {
            TEXT: textShadow('SCORE: 0'),
            X: numShadow(16),
            Y: numShadow(26),
            SIZE: numShadow(14),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_text',
          inputs: {
            TEXT: textShadow('WORLD TEXT'),
            X: numShadow(16),
            Y: numShadow(26),
            SIZE: numShadow(14),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_rect',
          inputs: {
            X: numShadow(40),
            Y: numShadow(280),
            W: numShadow(120),
            H: numShadow(24),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_rect_outline',
          inputs: {
            X: numShadow(40),
            Y: numShadow(280),
            W: numShadow(120),
            H: numShadow(24),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_circle',
          inputs: {
            X: numShadow(320),
            Y: numShadow(180),
            R: numShadow(20),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_circle_outline',
          inputs: {
            X: numShadow(320),
            Y: numShadow(180),
            R: numShadow(36),
            W: numShadow(1),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_line',
          inputs: {
            X1: numShadow(40),
            Y1: numShadow(40),
            X2: numShadow(200),
            Y2: numShadow(120),
            W: numShadow(2),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_lightning',
          inputs: {
            X1: numShadow(80),
            Y1: numShadow(180),
            X2: numShadow(320),
            Y2: numShadow(160),
            W: numShadow(2),
            JITTER: numShadow(12),
            SEC: numShadow(0.12),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_pixel',
          inputs: { X: numShadow(100), Y: numShadow(100) },
        },
        {
          kind: 'block',
          type: 'craft_draw_dot_sphere',
          inputs: {
            X: numShadow(320),
            Y: numShadow(180),
            R: numShadow(90),
            LABEL: textShadow('PULSAR'),
            SPEED: numShadow(0.9),
          },
          fields: {
            COLOR: '9',
            ACCENT: '14',
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_pseudo3d_road',
          inputs: {
            Y: numShadow(150),
            SCROLL: numShadow(0),
            CURVE: numShadow(0),
            OFFSET: numShadow(0),
          },
          fields: {
            ROAD: '0',
            GRASS: '4',
            CURB: '3',
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_mini_raycast',
          inputs: {
            X: numShadow(48),
            Y: numShadow(144),
            ANGLE: numShadow(0),
            FOV: numShadow(60),
          },
          fields: {
            WALL: '9',
            FLOOR: '0',
            CEIL: '11',
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_hud_bar',
          inputs: {
            X: numShadow(16),
            Y: numShadow(16),
            W: numShadow(120),
            H: numShadow(12),
            VAL: numShadow(75),
            MAX: numShadow(100),
          },
        },
        {
          kind: 'block',
          type: 'craft_draw_bar',
          inputs: {
            X: numShadow(16),
            Y: numShadow(16),
            W: numShadow(120),
            H: numShadow(12),
            VAL: numShadow(75),
            MAX: numShadow(100),
          },
        },
        { kind: 'block', type: 'craft_clear_drawings' },
        {
          kind: 'block',
          type: 'craft_set_tile_at',
          inputs: { COL: numShadow(0), ROW: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_set_tile_solid_at',
          inputs: { COL: numShadow(0), ROW: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_set_tile_zone_at',
          inputs: { COL: numShadow(0), ROW: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_clear_tile_at',
          inputs: { COL: numShadow(0), ROW: numShadow(0) },
        },
      ],
    },
    // 4b. PARTICLES & EMITTERS
    {
      kind: 'category',
      name: 'Particles',
      colour: '#C2410C',
      contents: [
        {
          kind: 'block',
          type: 'craft_particle_burst_preset',
          inputs: { COUNT: numShadow(20), X: numShadow(320), Y: numShadow(180) },
        },
        {
          kind: 'block',
          type: 'craft_particle_burst_actor',
          inputs: { COUNT: numShadow(12), DX: numShadow(-14), DY: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_emitter_start',
          inputs: {
            X: numShadow(320),
            Y: numShadow(240),
            RATE: numShadow(3),
          },
        },
        {
          kind: 'block',
          type: 'craft_emitter_attach',
          inputs: { DX: numShadow(-14), DY: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_emitter_set_rate',
          inputs: { RATE: numShadow(3) },
        },
        {
          kind: 'block',
          type: 'craft_emitter_move',
          inputs: { X: numShadow(320), Y: numShadow(180) },
        },
        { kind: 'block', type: 'craft_emitter_stop' },
        { kind: 'block', type: 'craft_particles_clear' },
      ],
    },
    // 5. SOUND & MUSIC
    {
      kind: 'category',
      name: 'Sound',
      colour: '#C83596',
      contents: [
        { kind: 'block', type: 'craft_play_music' },
        { kind: 'block', type: 'craft_stop_music' },
        { kind: 'block', type: 'craft_music_is_playing' },
        { kind: 'block', type: 'craft_play_asset_sound' },
        { kind: 'block', type: 'craft_play_sfx' },
        {
          kind: 'block',
          type: 'craft_play_tone',
          inputs: { FREQ: numShadow(440), DUR: numShadow(140) },
        },
        {
          kind: 'block',
          type: 'craft_play_note',
          inputs: { DUR: numShadow(180) },
        },
        { kind: 'block', type: 'craft_play_drum' },
        {
          kind: 'block',
          type: 'craft_set_volume',
          inputs: { VOL: numShadow(80) },
        },
      ],
    },
    // 6. SENSING, JOYPAD & INPUT
    {
      kind: 'category',
      name: 'Sensing',
      colour: '#0891B2',
      contents: [
        { kind: 'block', type: 'craft_input_axis' },
        { kind: 'block', type: 'craft_gamepad_connected' },
        { kind: 'block', type: 'craft_gamepad_button' },
        { kind: 'block', type: 'craft_gamepad_axis' },
        {
          kind: 'block',
          type: 'craft_gamepad_set_deadzone',
          inputs: { DZ: numShadow(0.15) },
        },
        {
          kind: 'block',
          type: 'craft_gamepad_rumble',
          inputs: { STR: numShadow(0.7), MS: numShadow(160) },
        },
        { kind: 'block', type: 'craft_key_held' },
        { kind: 'block', type: 'craft_any_key_held' },
        { kind: 'block', type: 'craft_last_key_pressed' },
        { kind: 'block', type: 'craft_touching_actor' },
        { kind: 'block', type: 'craft_touching_tag' },
        { kind: 'block', type: 'craft_actor_touching_name' },
        { kind: 'block', type: 'craft_list_actors_tag' },
        {
          kind: 'block',
          type: 'craft_raycast_tile_dist',
          inputs: {
            X: numShadow(100),
            Y: numShadow(100),
            ANGLE: numShadow(0),
            MAX: numShadow(320),
          },
        },
        {
          kind: 'block',
          type: 'craft_raycast_actor_hit',
          inputs: {
            X: numShadow(100),
            Y: numShadow(100),
            ANGLE: numShadow(0),
            MAX: numShadow(320),
          },
        },
        { kind: 'block', type: 'craft_touching_edge' },
        { kind: 'block', type: 'craft_touching_mouse' },
        { kind: 'block', type: 'craft_touching_solid_tile' },
        { kind: 'block', type: 'craft_touching_tile_zone' },
        {
          kind: 'block',
          type: 'craft_ceiling_above',
          inputs: { PX: numShadow(12) },
        },
        {
          kind: 'block',
          type: 'craft_actor_offscreen',
          inputs: { MARGIN: numShadow(24) },
        },
        { kind: 'block', type: 'craft_is_actor_invulnerable' },
        {
          kind: 'block',
          type: 'craft_solid_tile_at',
          inputs: { X: numShadow(320), Y: numShadow(180) },
        },
        {
          kind: 'block',
          type: 'craft_tile_zone_at',
          inputs: { X: numShadow(320), Y: numShadow(180) },
        },
        {
          kind: 'block',
          type: 'craft_is_tile_solid_cell',
          inputs: { COL: numShadow(0), ROW: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_world_to_tile',
          inputs: { PX: numShadow(160) },
        },
        { kind: 'block', type: 'craft_tilemap_size' },
        { kind: 'block', type: 'craft_actor_exists' },
        { kind: 'block', type: 'craft_actor_count' },
        { kind: 'block', type: 'craft_distance_actors' },
        {
          kind: 'block',
          type: 'craft_distance_point',
          inputs: { X: numShadow(320), Y: numShadow(180) },
        },
        { kind: 'block', type: 'craft_mouse_x' },
        { kind: 'block', type: 'craft_mouse_y' },
        { kind: 'block', type: 'craft_mouse_down' },
        { kind: 'block', type: 'craft_timer' },
        { kind: 'block', type: 'craft_reset_timer' },
        { kind: 'block', type: 'craft_frame_count' },
      ],
    },
    // 7. CONTROL & TIMERS
    {
      kind: 'category',
      name: 'Control',
      colour: '#EA580C',
      contents: [
        { kind: 'block', type: 'controls_if' },
        {
          kind: 'block',
          type: 'controls_if',
          extraState: { hasElse: true },
        },
        {
          kind: 'block',
          type: 'controls_repeat_ext',
          inputs: { TIMES: numShadow(10) },
        },
        {
          kind: 'block',
          type: 'controls_for',
          inputs: {
            FROM: numShadow(1),
            TO: numShadow(10),
            BY: numShadow(1),
          },
        },
        { kind: 'block', type: 'controls_forEach' },
        { kind: 'block', type: 'controls_whileUntil' },
        { kind: 'block', type: 'controls_flow_statements' },
        {
          kind: 'block',
          type: 'craft_every_n_frames',
          inputs: { N: numShadow(30) },
        },
        {
          kind: 'block',
          type: 'craft_every_n_seconds',
          inputs: { SEC: numShadow(1) },
        },
        {
          kind: 'block',
          type: 'craft_after_seconds',
          inputs: { SEC: numShadow(1) },
        },
        { kind: 'block', type: 'craft_stop_script' },
      ],
    },
    // 8. LOGIC
    {
      kind: 'category',
      name: 'Logic',
      colour: '#16A34A',
      contents: [
        { kind: 'block', type: 'logic_compare' },
        { kind: 'block', type: 'logic_operation' },
        { kind: 'block', type: 'logic_negate' },
        { kind: 'block', type: 'logic_boolean' },
        { kind: 'block', type: 'logic_ternary' },
      ],
    },
    // 9. MATH
    {
      kind: 'category',
      name: 'Math',
      colour: '#0D9488',
      contents: [
        { kind: 'block', type: 'math_number', fields: { NUM: 10 } },
        {
          kind: 'block',
          type: 'math_arithmetic',
          inputs: { A: numShadow(1), B: numShadow(1) },
        },
        {
          kind: 'block',
          type: 'math_random_int',
          inputs: { FROM: numShadow(1), TO: numShadow(100) },
        },
        { kind: 'block', type: 'math_random_float' },
        {
          kind: 'block',
          type: 'math_round',
          inputs: { NUM: numShadow(3.5) },
        },
        {
          kind: 'block',
          type: 'math_single',
          inputs: { NUM: numShadow(9) },
        },
        {
          kind: 'block',
          type: 'math_trig',
          inputs: { NUM: numShadow(45) },
        },
        { kind: 'block', type: 'math_constant' },
        {
          kind: 'block',
          type: 'math_number_property',
          inputs: { NUMBER_TO_CHECK: numShadow(4) },
        },
        {
          kind: 'block',
          type: 'math_modulo',
          inputs: { DIVIDEND: numShadow(60), DIVISOR: numShadow(10) },
        },
        {
          kind: 'block',
          type: 'math_constrain',
          inputs: { VALUE: numShadow(50), LOW: numShadow(0), HIGH: numShadow(640) },
        },
        {
          kind: 'block',
          type: 'craft_lerp',
          inputs: { A: numShadow(0), B: numShadow(100), T: numShadow(0.15) },
        },
        {
          kind: 'block',
          type: 'craft_atan2',
          inputs: {
            X1: numShadow(0),
            Y1: numShadow(0),
            X2: numShadow(100),
            Y2: numShadow(100),
          },
        },
      ],
    },
    // 10. TEXT
    {
      kind: 'category',
      name: 'Text',
      colour: '#475569',
      contents: [
        { kind: 'block', type: 'text', fields: { TEXT: 'Hello' } },
        { kind: 'block', type: 'text_join' },
        {
          kind: 'block',
          type: 'text_length',
          inputs: { VALUE: textShadow('PULSAR') },
        },
        {
          kind: 'block',
          type: 'text_isEmpty',
          inputs: { VALUE: textShadow('') },
        },
        {
          kind: 'block',
          type: 'text_indexOf',
          inputs: { VALUE: textShadow('PULSAR OS'), FIND: textShadow('OS') },
        },
        {
          kind: 'block',
          type: 'text_charAt',
          inputs: { VALUE: textShadow('PULSAR') },
        },
        {
          kind: 'block',
          type: 'text_getSubstring',
          inputs: { STRING: textShadow('PULSAR OS') },
        },
        {
          kind: 'block',
          type: 'text_changeCase',
          inputs: { TEXT: textShadow('pulsar') },
        },
        {
          kind: 'block',
          type: 'text_trim',
          inputs: { TEXT: textShadow('  abc  ') },
        },
        {
          kind: 'block',
          type: 'craft_text_contains',
          inputs: { TEXT: textShadow('PULSAR OS'), FIND: textShadow('OS') },
        },
        {
          kind: 'block',
          type: 'craft_text_replace',
          inputs: {
            FIND: textShadow('old'),
            REPLACE: textShadow('new'),
            TEXT: textShadow('old score'),
          },
        },
        {
          kind: 'block',
          type: 'craft_text_split',
          inputs: { TEXT: textShadow('a,b,c'), SEP: textShadow(',') },
        },
      ],
    },
    // 11. LISTS (Scratch-style Lists & Arrays)
    {
      kind: 'category',
      name: 'Lists',
      colour: '#6366F1',
      contents: [
        { kind: 'block', type: 'lists_create_empty' },
        { kind: 'block', type: 'lists_create_with' },
        {
          kind: 'block',
          type: 'lists_repeat',
          inputs: { ITEM: numShadow(0), NUM: numShadow(5) },
        },
        { kind: 'block', type: 'lists_length' },
        { kind: 'block', type: 'lists_isEmpty' },
        { kind: 'block', type: 'lists_indexOf' },
        { kind: 'block', type: 'lists_getIndex' },
        { kind: 'block', type: 'lists_setIndex' },
        {
          kind: 'block',
          type: 'craft_list_push',
          inputs: { ITEM: textShadow('item') },
        },
        {
          kind: 'block',
          type: 'craft_list_join',
          inputs: { SEP: textShadow(', ') },
        },
      ],
    },
    // 12. FILES & OS (Disk Text Files, Save Data & PULSAR VFS)
    {
      kind: 'category',
      name: 'Files & OS',
      colour: '#4F46E5',
      contents: [
        {
          kind: 'block',
          type: 'craft_file_write',
          inputs: { NAME: textShadow('notes.txt'), TEXT: textShadow('Hello PULSAR!') },
        },
        {
          kind: 'block',
          type: 'craft_file_append',
          inputs: { TEXT: textShadow('Score: 100'), NAME: textShadow('log.txt') },
        },
        {
          kind: 'block',
          type: 'craft_file_read',
          inputs: { NAME: textShadow('notes.txt') },
        },
        {
          kind: 'block',
          type: 'craft_file_exists',
          inputs: { NAME: textShadow('notes.txt') },
        },
        {
          kind: 'block',
          type: 'craft_file_delete',
          inputs: { NAME: textShadow('notes.txt') },
        },
        { kind: 'block', type: 'craft_file_list' },
        {
          kind: 'block',
          type: 'craft_save_set',
          inputs: { KEY: textShadow('highscore'), VAL: numShadow(100) },
        },
        {
          kind: 'block',
          type: 'craft_save_get',
          inputs: { KEY: textShadow('highscore'), DEF: numShadow(0) },
        },
        {
          kind: 'block',
          type: 'craft_save_has',
          inputs: { KEY: textShadow('highscore') },
        },
        {
          kind: 'block',
          type: 'craft_save_delete',
          inputs: { KEY: textShadow('highscore') },
        },
        { kind: 'block', type: 'craft_save_clear' },
        { kind: 'block', type: 'craft_fs_list' },
        { kind: 'block', type: 'craft_fs_current_disk' },
        {
          kind: 'block',
          type: 'craft_fs_disk_exists',
          inputs: { NAME: textShadow('Untitled Project') },
        },
        { kind: 'block', type: 'craft_fs_list_assets' },
        {
          kind: 'block',
          type: 'craft_fs_asset_exists',
          inputs: { NAME: textShadow('Player') },
        },
        { kind: 'block', type: 'craft_os_open_app' },
      ],
    },
    // 12. VARIABLES
    {
      kind: 'category',
      name: 'Variables',
      colour: '#E11D48',
      custom: 'VARIABLE',
    },
    // 13. MY BLOCKS / FUNCTIONS
    {
      kind: 'category',
      name: 'Functions',
      colour: '#9333EA',
      custom: 'PROCEDURE',
    },
  ],
};

export const CRAFT_BLOCKLY_THEME_SLATE = Blockly.Theme.defineTheme('craftZelosSlate', {
  name: 'craftZelosSlate',
  base: Blockly.Themes.Zelos,
  componentStyles: {
    workspaceBackgroundColour: '#1A1D26',
    toolboxBackgroundColour: '#D8D0BE',
    toolboxForegroundColour: '#17161C',
    flyoutBackgroundColour: '#242938',
    flyoutForegroundColour: '#F4EFE4',
    flyoutOpacity: 0.98,
    scrollbarColour: '#C4BAA4',
    scrollbarOpacity: 0.85,
    insertionMarkerColour: '#F06E1E',
    insertionMarkerOpacity: 0.5,
  },
  fontStyle: {
    family: '"Silkscreen", "JetBrains Mono", ui-monospace, monospace',
    weight: '400',
    size: 10,
  },
});

export const CRAFT_BLOCKLY_THEME_BEIGE = Blockly.Theme.defineTheme('craftZelosBeige', {
  name: 'craftZelosBeige',
  base: Blockly.Themes.Zelos,
  componentStyles: {
    workspaceBackgroundColour: '#1A1D26',
    toolboxBackgroundColour: '#D8D0BE',
    toolboxForegroundColour: '#17161C',
    flyoutBackgroundColour: '#242938',
    flyoutForegroundColour: '#F4EFE4',
    flyoutOpacity: 0.98,
    scrollbarColour: '#C4BAA4',
    scrollbarOpacity: 0.85,
    insertionMarkerColour: '#F06E1E',
    insertionMarkerOpacity: 0.5,
  },
  fontStyle: {
    family: '"Silkscreen", "JetBrains Mono", ui-monospace, monospace',
    weight: '400',
    size: 10,
  },
});

export const CRAFT_BLOCKLY_THEME_DARK = Blockly.Theme.defineTheme('craftZelosDark', {
  name: 'craftZelosDark',
  base: Blockly.Themes.Zelos,
  componentStyles: {
    workspaceBackgroundColour: '#121722',
    toolboxBackgroundColour: '#1E2636',
    toolboxForegroundColour: '#EEF3FA',
    flyoutBackgroundColour: '#1B2230',
    flyoutForegroundColour: '#EEF3FA',
    flyoutOpacity: 0.98,
    scrollbarColour: '#3B4963',
    scrollbarOpacity: 0.85,
    insertionMarkerColour: '#53B0FF',
    insertionMarkerOpacity: 0.55,
  },
  fontStyle: {
    family: '"Silkscreen", "JetBrains Mono", ui-monospace, monospace',
    weight: '400',
    size: 10,
  },
});

export const CRAFT_BLOCKLY_THEME = CRAFT_BLOCKLY_THEME_SLATE;

export function getCraftBlocklyTheme(theme: CraftTheme): Blockly.Theme {
  if (
    theme === 'dark-neumorph' ||
    theme === 'hybrid-dark' ||
    theme === 'graphite-dark' ||
    theme === 'nord-frost'
  ) {
    return CRAFT_BLOCKLY_THEME_DARK;
  }
  if (theme === 'retro-beige' || theme === 'hybrid-cream') return CRAFT_BLOCKLY_THEME_BEIGE;
  return CRAFT_BLOCKLY_THEME_SLATE;
}

export function buildEmptyStarterWorkspace(): Record<string, unknown> {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'craft_event_start',
          x: 36,
          y: 28,
        },
      ],
    },
  };
}
