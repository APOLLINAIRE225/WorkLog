/*M!999999\- enable the sandbox mode */ 
-- MariaDB dump 10.19-11.8.6-MariaDB, for debian-linux-gnu (x86_64)
--
-- Host: localhost    Database: WorkLog
-- ------------------------------------------------------
-- Server version	11.8.6-MariaDB-0+deb13u1 from Debian

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*M!100616 SET @OLD_NOTE_VERBOSITY=@@NOTE_VERBOSITY, NOTE_VERBOSITY=0 */;

--
-- Table structure for table `activity_logs`
--

DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_logs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `action` varchar(100) NOT NULL,
  `subject_type` varchar(50) DEFAULT NULL,
  `subject_id` int(10) unsigned DEFAULT NULL,
  `details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`details`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_activity_user` (`user_id`),
  KEY `idx_activity_time` (`created_at`),
  CONSTRAINT `fk_activity_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=45 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_logs`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `activity_logs` WRITE;
/*!40000 ALTER TABLE `activity_logs` DISABLE KEYS */;
INSERT INTO `activity_logs` VALUES
(1,1,'auth.login',NULL,NULL,NULL,'2026-04-12 21:46:54'),
(2,1,'auth.login',NULL,NULL,NULL,'2026-04-12 21:48:30'),
(3,1,'auth.login',NULL,NULL,NULL,'2026-04-12 21:52:34'),
(4,1,'entry.created','entry',3,'{\"task\":\"dkdjdjekekzk\",\"status\":\"done\"}','2026-04-12 22:02:44'),
(5,1,'entry.deleted','entry',3,NULL,'2026-04-12 22:03:02'),
(6,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:04:01'),
(7,1,'entry.created','entry',4,'{\"task\":\"actualit\\u00e9s\",\"status\":\"done\"}','2026-04-12 22:10:20'),
(8,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:13:00'),
(9,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:14:59'),
(10,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:28:24'),
(11,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:30:00'),
(12,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:31:10'),
(13,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:38:25'),
(14,1,'auth.login',NULL,NULL,NULL,'2026-04-12 22:40:35'),
(15,1,'task.created','task',1,'{\"title\":\"pr\\u00e9paration pour inventaire\"}','2026-04-12 22:46:06'),
(16,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:00:52'),
(17,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:03:06'),
(18,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:04:00'),
(19,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:04:48'),
(20,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:05:55'),
(21,1,'entry.updated','entry',1,'{\"task\":\"Raport de janvier 2026\",\"status\":\"done\"}','2026-04-12 23:07:03'),
(22,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:24:33'),
(23,1,'entry.updated','entry',4,'{\"task\":\"actualit\\u00e9s\",\"status\":\"done\"}','2026-04-12 23:25:32'),
(24,1,'auth.login',NULL,NULL,NULL,'2026-04-12 23:44:55'),
(25,1,'upload.created','upload',NULL,'{\"name\":\"ra.pdf\",\"mime\":\"application\\/pdf\"}','2026-04-12 23:46:02'),
(26,1,'entry.updated','entry',2,'{\"task\":\"test\",\"status\":\"done\"}','2026-04-12 23:46:02'),
(27,1,'auth.login',NULL,NULL,NULL,'2026-04-13 00:09:15'),
(28,1,'upload.created','upload',NULL,'{\"name\":\"distro.png\",\"mime\":\"image\\/png\"}','2026-04-13 00:13:08'),
(29,1,'entry.created','entry',5,'{\"task\":\"TEST DE FICHIER EXSEL\",\"status\":\"done\"}','2026-04-13 00:13:08'),
(30,1,'auth.login',NULL,NULL,NULL,'2026-04-13 00:32:30'),
(31,1,'upload.created','upload',NULL,'{\"name\":\"LICENSE.txt\",\"mime\":\"text\\/plain\"}','2026-04-13 00:38:17'),
(32,1,'upload.created','upload',NULL,'{\"name\":\"LICENSE.TXT\",\"mime\":\"text\\/plain\"}','2026-04-13 00:40:04'),
(33,1,'auth.login',NULL,NULL,NULL,'2026-04-13 00:42:12'),
(34,1,'upload.created','upload',NULL,'{\"name\":\"hub-document.xlsx\",\"mime\":\"application\\/vnd.openxmlformats-officedocument.spreadsheetml.sheet\"}','2026-04-13 00:44:37'),
(35,1,'auth.login',NULL,NULL,NULL,'2026-04-13 00:46:33'),
(36,1,'upload.created','upload',NULL,'{\"name\":\"hub-document.pdf\",\"mime\":\"application\\/pdf\"}','2026-04-13 00:59:03'),
(37,1,'upload.created','upload',NULL,'{\"name\":\"pays.txt\",\"mime\":\"text\\/plain\"}','2026-04-13 01:02:27'),
(38,1,'auth.login',NULL,NULL,NULL,'2026-04-13 01:13:43'),
(39,1,'task.created','task',2,'{\"title\":\"Fin des calculs des sorties de songon\"}','2026-04-13 01:29:02'),
(40,1,'auth.login',NULL,NULL,NULL,'2026-04-13 01:42:34'),
(41,1,'auth.login',NULL,NULL,NULL,'2026-04-13 01:52:46'),
(42,1,'upload.created','upload',NULL,'{\"name\":\"sortie des produits en detail-1.xlsx\",\"mime\":\"application\\/vnd.openxmlformats-officedocument.spreadsheetml.sheet\"}','2026-04-13 01:53:11'),
(43,1,'auth.login',NULL,NULL,NULL,'2026-04-13 01:57:33'),
(44,1,'upload.created','upload',NULL,'{\"name\":\"test36.xlsx\",\"mime\":\"application\\/vnd.openxmlformats-officedocument.spreadsheetml.sheet\"}','2026-04-13 01:58:32');
/*!40000 ALTER TABLE `activity_logs` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `app_settings`
--

DROP TABLE IF EXISTS `app_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `app_settings` (
  `setting_key` varchar(100) NOT NULL,
  `setting_value` text DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `app_settings`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `app_settings` WRITE;
/*!40000 ALTER TABLE `app_settings` DISABLE KEYS */;
INSERT INTO `app_settings` VALUES
('allow_self_register','1','2026-04-12 23:00:02');
/*!40000 ALTER TABLE `app_settings` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `attachments`
--

DROP TABLE IF EXISTS `attachments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `attachments` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `entity_type` enum('entry','task') NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `stored_path` varchar(255) NOT NULL,
  `mime_type` varchar(120) NOT NULL,
  `file_ext` varchar(20) NOT NULL,
  `file_size` int(10) unsigned NOT NULL DEFAULT 0,
  `uploaded_by` int(10) unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_entity` (`entity_type`,`entity_id`),
  KEY `idx_uploaded_by` (`uploaded_by`),
  CONSTRAINT `fk_attachments_user` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attachments`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `attachments` WRITE;
/*!40000 ALTER TABLE `attachments` DISABLE KEYS */;
INSERT INTO `attachments` VALUES
(1,'entry',2,'ra.pdf','uploads/a4df34c177a9281ec6e9eda9b2cf42ca_ra.pdf','application/pdf','pdf',34822,1,'2026-04-12 23:46:02'),
(2,'entry',5,'distro.png','uploads/5ba02acde24cfc21a724b8941a5aeecb_distro.png','image/png','png',177551,1,'2026-04-13 00:13:08');
/*!40000 ALTER TABLE `attachments` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `documents`
--

DROP TABLE IF EXISTS `documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `documents` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `title` varchar(255) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `stored_path` varchar(255) NOT NULL,
  `mime_type` varchar(120) NOT NULL,
  `file_ext` varchar(20) NOT NULL,
  `file_size` int(10) unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_documents_user` (`user_id`),
  CONSTRAINT `fk_documents_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `documents`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `documents` WRITE;
/*!40000 ALTER TABLE `documents` DISABLE KEYS */;
INSERT INTO `documents` VALUES
(1,1,'LICENSE.txt','LICENSE.txt','uploads/60cfbf68e0ec06f530c945240be44476_LICENSE.txt','text/plain','txt',43682,'2026-04-13 00:38:17','2026-04-13 00:38:17'),
(2,1,'LICENSE.txt','LICENSE.TXT','uploads/ca86c6e92da1407f54b01835c54afce7_LICENSE.TXT','text/plain','txt',43682,'2026-04-13 00:40:05','2026-04-13 00:40:05'),
(3,1,'hub-document.xlsx','hub-document.xlsx','uploads/2489020545be8c8b2f069bc776727444_hub-document.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx',16149,'2026-04-13 00:44:37','2026-04-13 00:44:37'),
(5,1,'pays.txt','pays.txt','uploads/baf9f86f6adb41a66b4de987fe338d2e_pays.txt','text/plain','txt',448,'2026-04-13 01:02:27','2026-04-13 01:02:27'),
(6,1,'sortie des produits en detail-1.xlsx','sortie des produits en detail-1.xlsx','uploads/1c0e21772c7727fd080b4a65572ecaa8_sortie_des_produits_en_detail-1.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx',76203,'2026-04-13 01:53:11','2026-04-13 01:53:11');
/*!40000 ALTER TABLE `documents` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `entries`
--

DROP TABLE IF EXISTS `entries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `entries` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `task` text NOT NULL,
  `action` varchar(100) DEFAULT NULL,
  `target` varchar(100) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `status` enum('done','pending','escalated') NOT NULL DEFAULT 'done',
  `category` varchar(80) DEFAULT NULL,
  `starred` tinyint(1) NOT NULL DEFAULT 0,
  `image` varchar(255) DEFAULT NULL,
  `linked_task_id` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_user_created` (`user_id`,`created_at`),
  KEY `idx_status` (`user_id`,`status`),
  KEY `idx_starred` (`user_id`,`starred`),
  KEY `idx_category` (`user_id`,`category`(40)),
  FULLTEXT KEY `ft_task_note` (`task`,`note`),
  CONSTRAINT `fk_entries_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `entries`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `entries` WRITE;
/*!40000 ALTER TABLE `entries` DISABLE KEYS */;
INSERT INTO `entries` VALUES
(1,1,'Raport de janvier 2026','delivered','patronne','le raport a ete delivre a madame la directrice','done','CALCULS DES SORTIE',1,'uploads/0c6ac3cb70f60f473b4ed699d6a30d06_17760388157082498130487053178368.jpg',NULL,'2026-04-12 18:24:35'),
(2,1,'test','sent','secretaire','test 23','done','raport',1,'uploads/c1084fb6163bcbad4fb0b927a04936c5_images__1_.jpg',NULL,'2026-04-12 19:17:45'),
(4,1,'actualités','delivered','secrétaire','deja livré','done','raport',1,'uploads/4a6470f4b3d19d9b097dca661381fbd7_17760354284717602326056710968149.jpg',NULL,'2026-04-12 22:10:20'),
(5,1,'TEST DE FICHIER EXSEL','sent','TEST','ADD','done','RAPORT',0,NULL,1,'2026-04-13 00:13:08');
/*!40000 ALTER TABLE `entries` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `type` varchar(60) NOT NULL,
  `title` varchar(255) NOT NULL,
  `body` text DEFAULT NULL,
  `link` varchar(255) DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_notif_user_read` (`user_id`,`is_read`),
  CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES
(1,1,'task_overdue','Task overdue: préparation pour inventaire','The deadline has passed. Review this task.','#tasks/1',1,'2026-04-12 22:46:06');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `tags`
--

DROP TABLE IF EXISTS `tags`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tags` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `color` varchar(7) NOT NULL DEFAULT '#6c63ff',
  `created_by` int(10) unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tag_name` (`name`),
  KEY `fk_tags_user` (`created_by`),
  CONSTRAINT `fk_tags_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tags`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `tags` WRITE;
/*!40000 ALTER TABLE `tags` DISABLE KEYS */;
/*!40000 ALTER TABLE `tags` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `task_tags`
--

DROP TABLE IF EXISTS `task_tags`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `task_tags` (
  `task_id` int(10) unsigned NOT NULL,
  `tag_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`task_id`,`tag_id`),
  KEY `fk_tt_tag` (`tag_id`),
  CONSTRAINT `fk_tt_tag` FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tt_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `task_tags`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `task_tags` WRITE;
/*!40000 ALTER TABLE `task_tags` DISABLE KEYS */;
/*!40000 ALTER TABLE `task_tags` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `tasks`
--

DROP TABLE IF EXISTS `tasks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tasks` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `priority` enum('low','medium','high') NOT NULL DEFAULT 'medium',
  `status` enum('todo','doing','done') NOT NULL DEFAULT 'todo',
  `deadline` date DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `assigned_to` int(10) unsigned DEFAULT NULL,
  `linked_entry_id` int(10) unsigned DEFAULT NULL,
  `completed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_tasks_assigned` (`assigned_to`),
  KEY `idx_tasks_created_by` (`created_by`),
  KEY `idx_tasks_status` (`status`),
  KEY `idx_tasks_deadline` (`deadline`),
  KEY `fk_tasks_entry` (`linked_entry_id`),
  CONSTRAINT `fk_tasks_assigned` FOREIGN KEY (`assigned_to`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_tasks_created` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tasks_entry` FOREIGN KEY (`linked_entry_id`) REFERENCES `entries` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tasks`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `tasks` WRITE;
/*!40000 ALTER TABLE `tasks` DISABLE KEYS */;
INSERT INTO `tasks` VALUES
(1,'préparation pour inventaire','inventaire de bingerville','high','todo','2026-04-12',1,1,5,NULL,'2026-04-12 22:46:06','2026-04-13 00:13:08'),
(2,'Fin des calculs des sorties de songon','tache terminé aujourd\'hui','high','done','2026-04-13',1,1,5,NULL,'2026-04-13 01:29:02','2026-04-13 01:29:02');
/*!40000 ALTER TABLE `tasks` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(60) NOT NULL,
  `role` enum('admin','manager','staff') NOT NULL DEFAULT 'staff',
  `display_name` varchar(100) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_username` (`username`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES
(1,'APOLLINAIRE','admin',NULL,NULL,'$2y$12$AquDOpBguAvtgVYNVv.e8uFZjtOGffzqOEiiN/vmLbL8FlF/ChBHK','2026-04-12 18:21:16'),
(2,'AURELIE','staff','AURELIE',NULL,'$2y$12$DPyqyeQovIZ/VGe3agcz8uPIgzHQ1jq7FUDFTOgGC87CJw5xxEwXa','2026-04-12 23:50:49');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*M!100616 SET NOTE_VERBOSITY=@OLD_NOTE_VERBOSITY */;

--
-- Table for DB-backed PHP sessions (required on stateless cloud hosts)
--

CREATE TABLE IF NOT EXISTS `php_sessions` (
  `id`         VARCHAR(128)  NOT NULL,
  `data`       MEDIUMTEXT    NOT NULL,
  `expires_at` INT UNSIGNED  NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dump completed on 2026-04-13  4:18:58
