CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`shop` text NOT NULL,
	`receipt` text NOT NULL,
	`info` text NOT NULL,
	`created` integer NOT NULL,
	`status` text NOT NULL,
	`paid` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`notice` text DEFAULT 'manual' NOT NULL,
	`revision` text NOT NULL,
	`fingerprint` text NOT NULL,
	FOREIGN KEY (`shop`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `orders_idx` ON `orders` (`shop`,`created`);--> statement-breakpoint
CREATE INDEX `receipt_idx` ON `orders` (`receipt`);--> statement-breakpoint
CREATE INDEX `recent_idx` ON `orders` (`fingerprint`,`created`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`shop` text NOT NULL,
	`info` text NOT NULL,
	`stock` integer NOT NULL,
	`revision` text NOT NULL,
	`created` integer NOT NULL,
	`visible` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`shop`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_available" CHECK("products"."stock" >= 0)
);
--> statement-breakpoint
CREATE INDEX `catalog_idx` ON `products` (`shop`,`visible`);--> statement-breakpoint
CREATE TABLE `shops` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`info` text NOT NULL,
	`revision` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `owner_idx` ON `shops` (`owner`);
CREATE TABLE order_changes(seq INTEGER PRIMARY KEY AUTOINCREMENT,orderId TEXT UNIQUE NOT NULL REFERENCES orders(id));
CREATE TRIGGER new_order AFTER INSERT ON orders BEGIN
 INSERT INTO order_changes(orderId) VALUES (NEW.id);
END;
CREATE TRIGGER changed_order AFTER UPDATE ON orders BEGIN
 DELETE FROM order_changes WHERE orderId=NEW.id;
 INSERT INTO order_changes(orderId) VALUES (NEW.id);
END;
